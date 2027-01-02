import { assert, expect } from "@effect/vitest"
import { Effect } from "effect"
import { withFolder } from "../runtime/fixtures.ts"
import { checkRetry, killed, launch, occurrenceProblems, runRetry } from "./crash-driver.ts"
import {
  bytesOf, expectFileBytes, expectRecovered, expectSameBytes, expectedFiles,
  publication, put, requestImage, seed, snapshot,
} from "./crash-images.ts"
import { creationMoments, replacementMoments, type Moment } from "./crash-moments.ts"
import { answerLine, firstRequest, isCreation, requestLine, type RequestKind } from "./crash-requests.ts"

export const aimed = (kind: RequestKind) => Effect.gen(function* () {
  const moments = isCreation(kind) ? creationMoments : replacementMoments
  const tried = []
  for (const moment of moments) {
    const hit = yield* withFolder((folder) => checkMoment(folder, kind, moment))
    tried.push(hit)
  }
  const expectedCount = isCreation(kind) ? 15 : 17
  expect(tried).toHaveLength(expectedCount)
  expect(new Set(tried).size).toBe(expectedCount)
  expect(tried).toEqual(moments.map(selectorFor))
})

const selectorFor = ({ call, side }: Moment) => `${call} ${side}`

const checkMoment = Effect.fnUntraced(function* (
  folder: string, kind: RequestKind, moment: Moment,
) {
  const number = firstRequest
  const base = seed(folder, kind, number - 1)
  const next = requestImage(kind, number)
  const selector = selectorFor(moment)
  const { line, answered, hit } = yield* killAt(folder, kind, selector)
  const raw = snapshot(folder)
  const expected = moment.published ? put(base, next) : base
  const observed = publication(raw.files, base, [next], answered)
  expect(observed.whole).toEqual([])
  expect(observed.missingAnsweredRequests).toEqual([])
  expect(answered).toBe(0)
  expectFileBytes(raw.files, expectedFiles(expected))
  expectTemporaryBytes(raw.temporary, temporaryBytes(moment, next.text), selector)
  expect(observed.count).toBe(moment.published ? 1 : 0)
  yield* expectRecovered(folder, expected, next.game)
  yield* checkRetry(folder, kind, number, line, expected, moment.published)
  return hit
})

const temporaryBytes = (moment: Moment, text: string) => {
  const bytes = bytesOf(text)
  switch (moment.temporary) {
    case "absent": return []
    case "empty": return [new Uint8Array(0)]
    case "half": return [bytes.subarray(0, Math.floor(bytes.length / 2))]
    case "full": return [bytes]
  }
}

const expectTemporaryBytes = (
  actual: ReadonlyMap<string, Uint8Array>, expected: ReadonlyArray<Uint8Array>, label: string,
) => {
  expect(actual.size, label).toBe(expected.length)
  const observed = [...actual.values()]
  for (const [index, bytes] of expected.entries()) {
    const found = observed[index]
    assert(found !== undefined, label)
    expectSameBytes(found, bytes, label)
  }
}

export const killAt = (
  folder: string, kind: RequestKind, selector: string,
  mode: "aim" | "early" | "in-place" = "aim",
) => Effect.scoped(Effect.gen(function* () {
  const process = yield* launch(folder, mode, kind, firstRequest, selector)
  expect(yield* process.finished).toEqual(killed)
  const line = yield* process.line(0)
  expect(line).toBe(requestLine(kind, firstRequest))
  const marks = process.lines.slice(1, -1)
  if (marks.length > 0) expect(marks).toEqual([answerLine(1)])
  const marker = yield* process.line(process.lines.length - 1)
  expect(marker).toBe(`killed ${selector} ${line}`)
  return { line, answered: marks.length, hit: marker.split(" ").slice(1, 3).join(" ") }
}))

export const detectsEarlyAnswer = () => withFolder((folder) => Effect.gen(function* () {
  const next = requestImage("start", firstRequest)
  const { answered } = yield* killAt(folder, "start", "link before", "early")
  const raw = snapshot(folder)
  const observed = publication(raw.files, [], [next], answered)
  expect(observed.whole).toEqual([])
  expect(observed.missingAnsweredRequests).toEqual([{ name: next.name, request: 1 }])
  expect(raw.files).toEqual(new Map())
  expectTemporaryBytes(raw.temporary, [bytesOf(next.text)], "early answer")
}))

export const detectsInPlaceWrite = () => withFolder((folder) => Effect.gen(function* () {
  const base = seed(folder, "act", firstRequest - 1)
  const next = requestImage("act", firstRequest)
  const { answered } = yield* killAt(folder, "act", "write during", "in-place")
  const raw = snapshot(folder)
  const bytes = bytesOf(next.text)
  const observed = publication(raw.files, base, [next], answered)
  expect(observed.whole).toEqual(["disk files match no whole request prefix"])
  expect(observed.missingAnsweredRequests).toEqual([])
  expectFileBytes(raw.files, new Map([[next.name, bytes.subarray(0, Math.floor(bytes.length / 2))]]))
}))

export const detectsMissingIdentifier = () => withFolder((folder) => Effect.gen(function* () {
  const base = seed(folder, "act", firstRequest - 1)
  const next = requestImage("act", firstRequest)
  yield* killAt(folder, "act", "rename after")
  const raw = snapshot(folder)
  const observed = publication(raw.files, base, [next], 0)
  expect(observed).toEqual({ count: 1, images: [next], whole: [], missingAnsweredRequests: [] })
  expect(raw.temporary.size).toBe(0)
  yield* expectRecovered(folder, [next], next.game)
  expect(occurrenceProblems(folder, firstRequest)).toEqual([])
  yield* runRetry(folder, "act", firstRequest, "-")
  expect(occurrenceProblems(folder, firstRequest))
    .toEqual([{ request: firstRequest, expected: 1, actual: 2 }])
}))
