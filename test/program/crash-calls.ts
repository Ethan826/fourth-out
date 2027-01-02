import { Effect, String } from "effect"
import { writeFileSync } from "node:fs"
import { kill, pid } from "node:process"
import type { FileCalls } from "../../src/runtime/file-calls.ts"
import { nodeFileCalls } from "../../src/runtime/node-files.ts"
import type { SaveCall } from "./crash-moments.ts"

export type ChildMode =
  | "aim" | "stream" | "retry" | "hold" | "reopen"
  | "withhold" | "early" | "in-place"

export const say = (line: string) => {
  writeFileSync(1, `${line}\n`)
}

export const die = (line: string) => {
  say(line)
  kill(pid, "SIGKILL")
}

export const instrumentDisk = (
  mode: ChildMode, selector: string, gamePath: string,
) => {
  let request: string = String.empty
  let saving = false
  let reserved: string = String.empty
  let reservations = 0
  const boundary = (call: SaveCall, side: string) => Effect.sync(() => {
    if (saving && selector === `${call} ${side}`) {
      die(`killed ${call} ${side} ${request}`)
    }
  })

  const observe = <A, E>(call: SaveCall, effect: Effect.Effect<A, E>) =>
    boundary(call, "before").pipe(
      Effect.andThen(effect),
      Effect.tap(() => boundary(call, "after")),
    )

  const observeWrite = (calls: FileCalls<number>) =>
    (handle: number, bytes: Uint8Array) => {
      const write = selector === "write during"
        ? splitWrite(calls, handle, bytes) : calls.write(handle, bytes)
      return observe("write", write)
    }

  const splitWrite = (calls: FileCalls<number>, handle: number, bytes: Uint8Array) =>
    Effect.gen(function* () {
      const middle = Math.floor(bytes.byteLength / 2)
      const partial = bytes.subarray(0, middle)
      if (mode === "in-place") {
        writeFileSync(gamePath, partial)
      } else {
        yield* calls.write(handle, partial)
      }
      yield* boundary("write", "during")
      yield* calls.write(handle, bytes.subarray(middle))
    })

  const callsFor = (folder: string): FileCalls<number> => {
    const calls = nodeFileCalls(folder)
    if (mode === "stream") return calls
    return {
      ...calls,
      reserve: (name) => Effect.suspend(() => {
        saving = true
        reserved = name
        reservations += 1
        return observe("reserve", calls.reserve(name))
      }),
      write: observeWrite(calls),
      flushFile: (handle) => observe("flushFile", calls.flushFile(handle)),
      close: (handle) => observe("close", calls.close(handle)),
      read: (name) => observe("read", calls.read(name)),
      link: (temporary, name) => observe("link", calls.link(temporary, name)),
      rename: (temporary, name) => observe("rename", calls.rename(temporary, name)),
      flushFolder: observe("flushFolder", calls.flushFolder),
      remove: (name) => boundary("remove", "before").pipe(
        Effect.andThen(calls.remove(name)),
        // Replacement consumes this name at rename, so removal sees ENOENT.
        Effect.ensuring(boundary("remove", "after")),
        // Only the temporary file's removal ends the save.
        Effect.ensuring(Effect.sync(() => {
          if (name === reserved) saving = false
        })),
      ),
    }
  }
  return {
    callsFor,
    nameRequest: (line: string) => { request = line },
    reservations: () => reservations,
  }
}
