import { assert, expect } from "@effect/vitest"
import { Clock, Duration, Effect, Random, String } from "effect"
import { Buffer } from "node:buffer"
import { withFolder } from "../runtime/fixtures.ts"
import { checkRetry, exited, killed, launch } from "./crash-driver.ts"
import {
  bytesOf, expectRecovered, expectSameBytes, publication, requestImage, seed, snapshot,
} from "./crash-images.ts"
import {
  answerLine, firstRequest, isCreation, requestLine, streamLength, type RequestKind,
} from "./crash-requests.ts"

const minimumActiveKills = 20
const maximumAttempts = 120
type TrialKind = Exclude<RequestKind, "receive-new">

// Few random kills land inside a save, and how many is chance. The aimed
// kills cover every step of one, so a trial asks only that kills interrupt
// requests.
export const randomTrial = (kind: TrialKind) => Effect.gen(function* () {
  let attempts = 0
  let activeKills = 0
  while (attempts < maximumAttempts && activeKills < minimumActiveKills) {
    const saves = yield* Random.nextIntBetween(2, 6)
    const phase = yield* Random.next
    if (yield* withFolder((folder) => randomRound(folder, kind, saves, phase))) {
      activeKills += 1
    }
    attempts += 1
  }
  expect(activeKills, `${kind} kills with an unanswered request`)
    .toBe(minimumActiveKills)
}).pipe(Random.withSeed(`program-crash-${kind}`))

const randomRound = Effect.fnUntraced(function* (
  folder: string, kind: TrialKind, saves: number, phase: number,
) {
  const base = seed(folder, kind, firstRequest - 1)
  const { lines, signaled } = yield* streamKill(folder, kind, saves, phase)
  const trail = readTrail(kind, lines)
  const raw = snapshot(folder)
  const observed = publication(raw.files, base, trail.requests, trail.answered)
  expect(observed.whole).toEqual([])
  expect(observed.missingAnsweredRequests).toEqual([])
  expect(observed.count).toBeGreaterThanOrEqual(trail.answered)
  expect(observed.count).toBeLessThanOrEqual(trail.answered + 1)
  const last = trail.requests.at(-1)
  assert(last !== undefined)
  const pending = trail.requests[trail.answered]
  const pendingPublished = observed.count > trail.answered
  const canHaveTemporary = pending !== undefined && (!pendingPublished || isCreation(kind))
  expect(raw.temporary.size).toBeLessThanOrEqual(canHaveTemporary ? 1 : 0)
  for (const temporary of raw.temporary.values()) {
    assert(pending !== undefined)
    const bytes = bytesOf(pending.text)
    expect(Buffer.compare(temporary, bytes.subarray(0, temporary.byteLength))).toBe(0)
    if (pendingPublished) expectSameBytes(temporary, bytes, "published request")
  }
  yield* expectRecovered(folder, observed.images, last.game)
  yield* checkRetry(folder, kind, firstRequest + trail.requests.length - 1,
    trail.lastLine, observed.images, observed.count === trail.requests.length)
  return signaled && pending !== undefined
})

const streamKill = (
  folder: string, kind: TrialKind, saves: number, phase: number,
) => Effect.scoped(Effect.gen(function* () {
  const process = yield* launch(folder, "stream", kind, firstRequest)
  expect(yield* process.line(1)).toBe(answerLine(1))
  const measuredFrom = yield* Clock.currentTimeMillis
  expect(yield* process.line(saves * 2 - 1)).toBe(answerLine(saves))
  const measuredTo = yield* Clock.currentTimeMillis
  const pace = (measuredTo - measuredFrom) / (saves - 1)
  expect(yield* process.line(saves * 2)).toBe(requestLine(kind, firstRequest + saves))
  yield* Effect.sleep(Duration.millis(pace * phase))
  const signaled = yield* process.kill
  expect(yield* process.finished).toEqual(signaled ? killed : exited)
  if (!signaled) expect(process.lines).toHaveLength(streamLength * 2)
  return { lines: process.lines, signaled }
}))

const readTrail = (kind: TrialKind, lines: ReadonlyArray<string>) => {
  const requests = []
  let answered = 0
  let consumed = 0
  let lastLine: string = String.empty
  for (let offset = 0; offset < streamLength && consumed < lines.length; offset += 1) {
    const number = firstRequest + offset
    const line = lines[consumed]
    assert(line !== undefined)
    expect(line).toBe(requestLine(kind, number))
    lastLine = line
    requests.push(requestImage(kind, number))
    consumed += 1
    if (consumed === lines.length) break
    expect(lines[consumed]).toBe(answerLine(offset + 1))
    consumed += 1
    answered += 1
  }
  expect(consumed).toBe(lines.length)
  return { requests, answered, lastLine }
}
