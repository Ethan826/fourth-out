import { Effect, Option } from "effect"
import type { FileCalls } from "../../src/runtime/file-calls.ts"
import { FileCallFailed } from "../../src/runtime/runtime-failure.ts"
import { gameName } from "./fixtures.ts"

export type Call = "list" | "reserve" | "write" | "file flush" | "close" | "read" | "link" | "rename" | "folder flush" | "remove"
type ExternalChange = "edit whole" | "edit partial" | "delete game"
export type Trouble = "kill" | "kill in write" | "fail before" | "fail after" | ExternalChange
export const isExternal = (kind: Trouble): kind is ExternalChange =>
  kind === "edit whole" || kind === "edit partial" || kind === "delete game"
export interface Incident { readonly index: number; readonly kind: Trouble }
export interface Image {
  readonly bytes: Uint8Array
  readonly owner: "initial" | "save" | "edit" | "sentinel"
  readonly complete: boolean
}
export interface Publication {
  readonly index: number
  readonly call: "link" | "rename"
  readonly previous: Image | undefined
  readonly read: Image | undefined
  readonly previousCall: Call | undefined
}

interface Observation {
  readonly call: Call
  readonly game: Image | undefined
  readonly trouble: Exclude<Trouble, ExternalChange> | undefined
}

export const sentinelName = ".fourth-out-0000000000000000000000000000000.tmp"
export const originalText = Uint8Array.of(1, 2, 3)
export const newText = Uint8Array.of(4, 5, 6)
export const staleText = Uint8Array.of(7, 8, 9)
export const sentinel: Image = { bytes: Uint8Array.of(10), owner: "sentinel", complete: true }
export const initial: Image = { bytes: originalText, owner: "initial", complete: true }

export const initialFolder = (present: boolean) => {
  const folder = new Map<string, Image>([[sentinelName, sentinel]])
  if (present) folder.set(gameName, initial)
  return folder
}

export const model = (state: Map<string, Image>, incidents: ReadonlyArray<Incident>) => {
  const trace: Array<Call> = []
  const observations: Array<Observation> = []
  const edits: Array<{ readonly index: number; readonly image: Image | undefined }> = []
  const publications: Array<Publication> = []
  let killed = false
  let read: Image | undefined

  const atCall = <A>(call: Call, run: () => Effect.Effect<A, FileCallFailed>, half?: () => void) =>
    Effect.suspend(() => {
      if (killed) return Effect.die("process killed")
      const index = trace.length
      trace.push(call)
      const here = incidents.filter((incident) => incident.index === index)
      const change = here.map(({ kind }) => kind).find(isExternal)
      if (change !== undefined) editGame(change, index)
      const kind = here.map(({ kind }) => kind).find((kind) => !isExternal(kind))
      observations.push({ call, game: state.get(gameName), trouble: kind })
      if (kind === "kill" || kind === "kill in write") {
        if (kind === "kill in write") half?.()
        killed = true
        return Effect.die("process killed")
      }
      if (kind === "fail before") return ioFailure
      const result = run()
      return kind === "fail after" ? result.pipe(Effect.andThen(ioFailure)) : result
    })

  const editGame = (kind: ExternalChange, index: number) => {
    if (kind === "delete game") {
      state.delete(gameName)
      edits.push({ index, image: undefined })
      return
    }
    const image: Image = {
      bytes: Uint8Array.of(kind === "edit whole" ? 0x61 : 0xff, index, 0x62),
      owner: "edit",
      complete: kind === "edit whole",
    }
    edits.push({ index, image })
    state.set(gameName, image)
  }

  const publish = (call: "link" | "rename", temporary: string, name: string) => atCall(call, () => {
    const prepared = state.get(temporary)
    const previous = state.get(name)
    if (call === "link" && previous !== undefined) return fileError("EEXIST")
    if (prepared === undefined) return fileError("ENOENT")
    publications.push({ index: trace.length - 1, call, previous, read, previousCall: trace.at(-2) })
    state.set(name, prepared)
    if (call === "rename") state.delete(temporary)
    return Effect.void
  })

  const calls: FileCalls<string> = {
    plainNames: atCall("list", () => Effect.succeed([...state.keys()])),
    reserve: (name) => atCall("reserve", () => {
      if (state.has(name)) return fileError("EEXIST")
      state.set(name, { bytes: new Uint8Array(), owner: "save", complete: false })
      return Effect.succeed(name)
    }),
    write: (handle, bytes) => atCall("write", () => {
      state.set(handle, { bytes, owner: "save", complete: true })
      return Effect.void
    }, () => {
      state.set(handle, { bytes: bytes.subarray(0, 1), owner: "save", complete: false })
    }),
    flushFile: () => atCall("file flush", () => Effect.void),
    close: () => atCall("close", () => Effect.void),
    read: (name) => atCall("read", () => {
      read = state.get(name)
      return read === undefined ? fileError("ENOENT") : Effect.succeed(read.bytes)
    }),
    link: (temporary, name) => publish("link", temporary, name),
    rename: (temporary, name) => publish("rename", temporary, name),
    flushFolder: atCall("folder flush", () => Effect.void),
    remove: (name) => atCall("remove", () => {
      state.delete(name)
      return Effect.void
    }),
  }

  return { calls, trace, observations, edits, publications, killed: () => killed }
}

export const fileError = (code: string) =>
  Effect.fail(new FileCallFailed({ code: Option.some(code), detail: code }))

const ioFailure = fileError("EIO")
