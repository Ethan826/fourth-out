import { assert, expect } from "@effect/vitest"
import { Effect, Equal, Predicate } from "effect"
import { readFileSync } from "node:fs"
import { EntryKind } from "../../src/domain/ledger.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { decodeLedger } from "../../src/format/handoff/index.ts"
import { child } from "../runtime/child.ts"
import { replayOf, success } from "../support/decisions.ts"
import { answers } from "../features/propose-fixtures.ts"
import { folded, initialText, startSetup } from "./fixtures.ts"
import { receipt } from "./receive-fixtures.ts"
import type { ChildMode } from "./crash-calls.ts"
import {
  expectDiskBytes, expectedFiles, image, put, requestImage, snapshot, type Image,
} from "./crash-images.ts"
import {
  answerLine, appendEntry, hasRequestIdentifier, opening, requestLine,
  retryDeviceFor, retryLine, type RequestKind,
} from "./crash-requests.ts"

export const killed = { code: null, signal: "SIGKILL" }
export const exited = { code: 0, signal: null }

export const launch = (
  folder: string, mode: ChildMode, kind: RequestKind, number: number, selector = "-",
) => child(["program", folder, initialText, mode, kind, String(number), selector])

// The subprocess protocol carries JSON, including Effect's serialized data.
export const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

export const readResult = (line: string, tag: string): unknown => {
  const prefix = `${tag} `
  assert(line.startsWith(prefix), line)
  return JSON.parse(line.slice(prefix.length))
}

export const runRetry = (
  folder: string, kind: RequestKind, number: number, identifier: string,
) => Effect.scoped(Effect.gen(function* () {
  const process = yield* launch(folder, "retry", kind, number, identifier)
  const line = yield* process.line(2)
  expect(yield* process.finished).toEqual(exited)
  expect(process.lines).toEqual([retryLine(kind, number, identifier), answerLine(1), line])
  return readResult(line, "result")
}))

export const checkRetry = Effect.fnUntraced(function* (
  folder: string, kind: RequestKind, number: number,
  lastRequest: string, published: ReadonlyArray<Image>, saved: boolean,
) {
  expect(lastRequest).toBe(requestLine(kind, number))
  const identifier = hasRequestIdentifier(kind) ? lastRequest.split(" ")[3] : "-"
  assert(identifier !== undefined)
  const before = snapshot(folder)
  const actual = yield* runRetry(folder, kind, number, identifier)
  const next = requestImage(kind, number)
  const prior = published.find(({ name }) => name === next.name)
  const final = saved ? next : unpublishedRetry(kind, next, number)
  if (kind === "act") expect(occurrenceProblems(folder, number)).toEqual([])
  expect(actual).toEqual(wire(retryAnswer(kind, number, saved, final, prior)))
  expectDiskBytes(snapshot(folder), saved ? before : {
    files: expectedFiles(put(published, final)), temporary: new Map(),
  })
})

export const occurrenceProblems = (folder: string, number: number) => {
  const wanted = requestImage("act", number)
  const act = wanted.entries.at(-1)?.act
  assert(Predicate.isTagged(act, EntryKind.enums.Record))
  const entries = success(decodeLedger(readFileSync(`${folder}/${wanted.name}`, "utf8")))
  const count = entries.filter((entry) => Predicate.isTagged(entry.act, EntryKind.enums.Record) &&
    Equal.equals(entry.act.events, act.events)).length
  return count === 1 ? [] : [{ request: number, expected: 1, actual: count }]
}

const unpublishedRetry = (kind: RequestKind, next: Image, number: number): Image => {
  if (kind === "start") {
    return image(next.game, [opening(startSetup, next.game, retryDeviceFor(kind))])
  }
  if (kind !== "act") return next
  const [setupEntry, ...acts] = next.entries
  const earlier = acts.slice(0, -1)
  const parent = earlier.at(-1) ?? setupEntry
  const entry = appendEntry(parent.id, retryDeviceFor(kind), number)
  return image(next.game, [setupEntry, ...earlier, entry])
}

const retryAnswer = (
  kind: RequestKind, number: number, saved: boolean, final: Image, prior: Image | undefined,
) => {
  const reservations = saved ? 0 : 1
  const game = folded(...final.entries)
  if (kind === "start") {
    return { reservations, answer: { _tag: SavedKind.enums.GameStarted, game } }
  }
  if (kind !== "act") {
    const added = saved ? 0 : final.entries.length - (prior?.entries.length ?? 0)
    return { reservations, answer: receipt(added, ...final.entries) }
  }
  const entry = final.entries.at(-1)
  assert(entry !== undefined, String(number))
  if (saved) return { reservations, answer: { _tag: SavedKind.enums.AlreadySaved, entry } }
  return {
    reservations,
    proposal: { _tag: answers.Proposal, entry, moves: [], replay: replayOf(final.entries) },
    answer: { _tag: SavedKind.enums.ActSaved, game },
  }
}
