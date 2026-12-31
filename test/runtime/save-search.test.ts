import { expect, it } from "@effect/vitest"
import { Cause, Effect, Exit, Logger, ManagedRuntime, Match, Option } from "effect"
import type { GameFileCreateError, GameFileReplaceError } from "../../src/domain/game-file-errors.ts"
import { cleanTemporaryFiles, createOnDisk, replaceOnDisk } from "../../src/runtime/disk-saves.ts"
import { fixedBytes, gameName } from "./fixtures.ts"
import {
  initial, initialFolder, isExternal, model, newText, originalText, sentinel, sentinelName, staleText,
  type Call, type Image, type Incident, type Trouble,
} from "./save-model.ts"

interface Save {
  readonly kind: "create" | "replace"
  readonly before: Uint8Array
  readonly after: Uint8Array
}

const saves: ReadonlyArray<Save> = [originalText, newText].flatMap((after) => [
  { kind: "create", before: originalText, after },
  { kind: "replace", before: originalText, after },
  { kind: "replace", before: staleText, after },
])

it.effect("checks the exact file-call order of create and replace", () => Effect.gen(function* () {
  const create = model(initialFolder(false), [])
  yield* createOnDisk(create.calls, fixedBytes, gameName, newText)
  expect(create.trace).toEqual(["reserve", "write", "file flush", "close", "link", "folder flush", "remove"])
  const replace = model(initialFolder(true), [])
  yield* replaceOnDisk(replace.calls, fixedBytes, gameName, originalText, newText)
  expect(replace.trace).toEqual(["reserve", "write", "file flush", "close", "read", "rename", "folder flush", "remove"])
}))

// The bounded search took 212–338 ms locally with two test workers.
it.live("searches every reachable clean folder with up to two save troubles and one recovery trouble", () =>
  Effect.gen(function* () {
    const runtime = ManagedRuntime.make(Logger.layer([]))
    yield* Effect.ensuring(Effect.sync(() => { search(runtime) }), runtime.disposeEffect)
  }),
)

type SearchRuntime = ManagedRuntime.ManagedRuntime<never, never>

const search = (runtime: SearchRuntime) => {
  const pending = [initialFolder(false), initialFolder(true)]
  const states = new Set(pending.map(stateKey))
  const answers = new Set<string>()
  let cases = 0
  let recoveries = 0
  for (const state of pending) {
    for (const save of saves) {
      const run = (incidents: ReadonlyArray<Incident>) => {
        const before = new Map(state)
        const disk = model(before, incidents)
        const operation: Effect.Effect<void, GameFileCreateError | GameFileReplaceError> = save.kind === "create"
          ? createOnDisk(disk.calls, fixedBytes, gameName, save.after)
          : replaceOnDisk(disk.calls, fixedBytes, gameName, save.before, save.after)
        const exit = runtime.runSyncExit(operation)
        const answer = Exit.match(exit, {
          onSuccess: () => "saved",
          onFailure: (reason) => disk.killed() ? "killed" : Option.match(Cause.findErrorOption(reason), {
            onNone: () => expect.fail(`the simulated save failed outside its typed channel: ${Cause.pretty(reason)}`),
            onSome: classifyAnswer,
          }),
        })
        cases++
        answers.add(answer)
        const expected = expectedAnswer(save, disk.observations)
        if (answer !== expected) {
          const calls = disk.observations.map(({ call, trouble }) => trouble === undefined ? call : `${call}: ${trouble}`)
          expect.fail(`save answer matches the planted trouble: expected ${expected}, got ${answer} (${calls.join(", ")})`)
        }
        verifySave(state.get(gameName), save, before.get(gameName), disk, answer)
        recoveries += verifyRecovery(runtime, before, (state) => {
          const cleaned = stateKey(state)
          if (states.has(cleaned)) return
          states.add(cleaned)
          if (states.size > 5) expect.fail("recovery reached more than five folder states")
          const normalized = new Map(state)
          if (normalized.has(gameName)) normalized.set(gameName, initial)
          pending.push(normalized)
        })
        return disk.trace
      }
      const cleanTrace = run([])
      for (const first of incidentsOn(cleanTrace, 0, true)) {
        const trace = run([first])
        for (const second of incidentsOn(trace, first.index, true)) {
          // Two changes at one call are equivalent to the last change alone.
          if (second.index === first.index && (!isExternal(first.kind) || isExternal(second.kind))) continue
          run([first, second])
        }
      }
    }
  }
  expect([...states].sort()).toEqual(["absent", "present"])
  expect(cases).toBe(5922)
  expect(recoveries).toBe(50142)
  expect([...answers].sort()).toEqual(["GameFileChanged", "GameFileExists", "GameFileFailed", "GameFileUncertain", "killed", "saved"])
}

const expectedAnswer = (save: Save, observations: ReturnType<typeof model>["observations"]): string => {
  if (observations.some(({ trouble }) => trouble === "kill" || trouble === "kill in write")) return "killed"
  for (const { call, game, trouble } of observations) {
    const failed = trouble === "fail before" || trouble === "fail after"
    switch (call) {
      case "reserve":
      case "write":
      case "file flush":
        if (failed) return "GameFileFailed"
        break
      case "read":
        if (trouble === "fail before") return "GameFileFailed"
        if (game === undefined) return "GameFileChanged"
        if (failed) return "GameFileFailed"
        if (!sameText(game.bytes, save.before)) return "GameFileChanged"
        break
      case "link":
        if (trouble === "fail before") return "GameFileUncertain"
        if (game !== undefined) return "GameFileExists"
        if (failed) return "GameFileUncertain"
        break
      case "rename":
      case "folder flush":
        if (failed) return "GameFileUncertain"
        break
      case "close":
      case "remove":
      case "list":
        break
    }
  }
  return "saved"
}

const sameText = (left: Uint8Array, right: Uint8Array) =>
  left.length === right.length && left.every((byte, index) => byte === right[index])

const verifySave = (
  original: Image | undefined,
  save: Save,
  game: Image | undefined,
  disk: ReturnType<typeof model>,
  answer: string,
) => {
  const published = disk.publications.length > 0
  const latestEdit = disk.edits.at(-1)
  const latestPublication = disk.publications.at(-1)
  if (latestEdit !== undefined && (latestPublication === undefined || latestEdit.index > latestPublication.index)) {
    if (game !== latestEdit.image) expect.fail("the game lost the latest external change")
  } else if (game?.owner === "save") {
    if (!game.complete || game.bytes !== save.after) expect.fail("a save left a partial or incorrect game file")
    if (!published) expect.fail("the save wrote directly at the game name")
  } else if (game !== original) {
    expect.fail("the save removed or altered the original without publishing")
  }
  if (answer === "saved" && !published) expect.fail("reported saved without publishing this save's file")
  if (answer !== "saved" && answer !== "killed" && answer !== "GameFileUncertain" && published) {
    expect.fail("reported definite failure after publishing this save's file")
  }
  for (const entry of disk.publications) {
    if (save.kind === "create" && (entry.call !== "link" || entry.previous !== undefined)) {
      expect.fail("create published over an existing name or without the exclusive link")
    }
    if (save.kind === "replace" && (
      entry.previousCall !== "read" || entry.read === undefined || !sameText(entry.read.bytes, save.before)
    )) {
      expect.fail("replace published without an exact check immediately before rename")
    }
    const edit = disk.edits.filter(({ index }) => index <= entry.index).at(-1)
    if (save.kind === "replace" && edit !== undefined && edit.index !== entry.index) {
      expect.fail("replace lost an external change that was already present at the check")
    }
  }
}

const verifyRecovery = (runtime: SearchRuntime, before: Map<string, Image>, visit: (state: Map<string, Image>) => void) => {
  const original = before.get(gameName)
  const recover = (state: Map<string, Image>, incident?: Incident) => {
    const disk = model(state, incident === undefined ? [] : [incident])
    runtime.runSyncExit(cleanTemporaryFiles(disk.calls))
    if (state.get(gameName) !== original) expect.fail("startup cleanup changed the game file")
    if (state.get(sentinelName) !== sentinel) expect.fail("startup cleanup removed an unowned file")
    if (incident === undefined && state.size !== (original === undefined ? 1 : 2)) {
      expect.fail("a clean startup left a temporary name")
    }
    return disk.trace
  }
  const cleaned = new Map(before)
  const trace = recover(cleaned)
  visit(cleaned)
  let attempts = 1
  for (const incident of incidentsOn(trace, 0, false)) {
    const state = new Map(before)
    recover(state, incident)
    recover(state)
    visit(state)
    attempts += 2
  }
  return attempts
}

const stateKey = (state: Map<string, Image>) => [
  state.has(gameName) ? "present" : "absent",
  ...[...state.keys()].filter((name) => name !== gameName && name !== sentinelName).sort(),
].join("/")

const classifyAnswer = Match.type<GameFileCreateError | GameFileReplaceError>().pipe(
  Match.tag("GameFileChanged", () => "GameFileChanged"),
  Match.tag("GameFileExists", () => "GameFileExists"),
  Match.tag("GameFileFailed", () => "GameFileFailed"),
  Match.tag("GameFileNotPlain", () => "GameFileNotPlain"),
  Match.tag("GameFileUncertain", () => "GameFileUncertain"),
  Match.tag("GameTextNotUnicode", () => "GameTextNotUnicode"),
  Match.exhaustive,
)

const incidentsOn = (trace: ReadonlyArray<Call>, from: number, edits: boolean): ReadonlyArray<Incident> =>
  trace.flatMap((call, index) => {
    if (index < from) return []
    const troubles: Array<Trouble> = ["kill", "fail before", "fail after"]
    if (call === "write") troubles.push("kill in write")
    if (edits) troubles.push("edit whole", "edit partial", "delete game")
    return troubles.map((kind) => ({ index, kind }))
  })
