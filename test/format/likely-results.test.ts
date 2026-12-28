import { assert, expect, it } from "@effect/vitest"
import { Arbitrary, Option, Result, Schema } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { PlayButton, type LikelyEntry, type LikelyPlace,
  type LikelyResults } from "../../src/domain/likely-results.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { decodeLikelyResults, encodeLikelyResults } from "../../src/format/likely-results/index.ts"
import { entryText } from "../../src/format/likely-results/entry.ts"

const notice = "# The information used here was obtained free of charge from and is " +
  "copyrighted by Retrosheet. Interested parties may contact Retrosheet at " +
  "20 Sunset Rd., Newark, DE 19711."
const button = PlayButton.enums
const base = Base.enums
const plate = PlateBase.enums
const origin = RunnerOrigin.enums
const fielders = FieldingPosition.enums
const place = (base: PlateBase, retired = false, onError = false): LikelyPlace =>
  ({ base, retired, onError })

const placed = (batter: LikelyPlace, ...runners: ReadonlyArray<LikelyPlace>): LikelyEntry =>
  ({ batter: Option.some(batter), runners, outOrder: [], partBases: Option.none() })

const groundOut = placed(place(plate.First, true), place(plate.Second, true))
const baseless = {
  batter: Option.none(), runners: [place(plate.Second)],
  outOrder: [], partBases: Option.some([]),
}

const places = Arbitrary.schema(Schema.Struct({
  base: PlateBase, retired: Schema.Boolean, onError: Schema.Boolean,
}))

const largeSample = (
  reverse: boolean, onError: boolean, extraPlaces: ReadonlyArray<LikelyPlace>,
): LikelyResults => {
  const all = Object.values(plate).flatMap((base) =>
    [place(base), place(base, false, true), place(base, true), place(base, true, true)])
  const more = all.flatMap((first) => all.slice(0, 4).map((second) =>
    placed(place(plate.First, false, onError), first, second)))
  const [first, ...rest] = more
  assert(first !== undefined)
  const ground = { button: button.Ground, bases: [base.First],
    outs: 0, fielders: [] } satisfies LikelyResults[number]["situation"]
  const runnerFirst = { ...groundOut, outOrder: [origin.First, origin.Batter] }
  const batterFirst = { ...groundOut, outOrder: [origin.Batter, origin.First] }
  return [
    { situation: ground, entries: reverse ? [batterFirst, runnerFirst] : [runnerFirst, batterFirst] },
    { situation: { ...ground, fielders: [fielders.Shortstop, fielders.FirstBase] },
      entries: [runnerFirst] },
    { situation: { ...ground, button: button.Balk }, entries: [baseless] },
    { situation: { ...ground, button: button.Steal, bases: [base.First, base.Third] },
      entries: [{ ...baseless, runners: [place(plate.Second), place(plate.HomePlate)],
        partBases: Option.some([plate.Second, plate.HomePlate]) }] },
    { situation: { ...ground, button: button.Single, bases: [base.First, base.Second] },
      entries: [first, ...rest] },
    { situation: { ...ground, button: button.Double, bases: [] },
      entries: [placed(place(plate.First)), ...extraPlaces.map((place) => placed(place))] },
  ]
}

it.prop("preserves each generated row and writes the same text on re-encoding",
  [Arbitrary.schema(Schema.Boolean), Arbitrary.schema(Schema.Boolean),
    Arbitrary.array(places, { maxLength: 8 })], ([reverse, onError, extraPlaces]) => {
    const distinct = new Map(extraPlaces.map((place) => [entryText(placed(place)), place]))
    distinct.delete("1")
    const table = largeSample(reverse, onError, [...distinct.values()])
    const encoded = encodeLikelyResults(table)
    assert(Result.isSuccess(encoded))
    expect(encoded.success).toMatch(/^[A-S][0-2][0-7][1-9]* [A-Za-z]*[0-9_-][0-9A-Za-z_-]/mu)
    expect(encoded.success).toContain("X1,X2/1B\n")
    expect(encoded.success).toContain("X1,X2/B1\n")
    expect(encoded.success).toContain("-,2|\n")
    expect(encoded.success).toContain("-,2,H|second+homePlate\n")
    expect(encoded.success).toContain("He")
    const decoded = decodeLikelyResults(encoded.success)
    expect(decoded).toEqual(Result.succeed(table))
    expect(Result.flatMap(decoded, encodeLikelyResults)).toEqual(encoded)
  }, { arbitrary: { runs: 20 } })

const simple = [notice, "likely-results 1 3 3", "X1,X2/1B", "X1,2", "X1,X2/B1",
  "D01 AB", "D01643 C", "D11 B"]
const fileText = (lines: ReadonlyArray<string>) => lines.join("\n") + "\n"

it("reads an independently written version-one fixture", () => {
  const decoded = decodeLikelyResults(fileText(simple))
  assert(Result.isSuccess(decoded))
  expect(decoded.success.map(({ entries }) => entries.map(entryText)))
    .toEqual([["X1,X2/1B", "X1,2"], ["X1,X2/B1"], ["X1,2"]])
})

const changes: ReadonlyArray<readonly [number, string, string]> = [
  [1, notice.slice(2), "MissingNotice"],
  [2, "another-format 1 3 3", "WrongFormat"],
  [2, "likely-results 2 3 3", "NewerVersion"],
  [2, "likely-results 1 03 3", "UnreadableLine"],
  [2, "likely-results 1 3 2", "CountMismatch"],
  [3, "X1,Q/1B", "UnreadableLine"],
  [5, "X1,X2/1B", "DuplicateEntry"],
  [6, "D01 ZB", "UnknownEntryCode"],
  [6, "D01 AA", "DuplicateRowEntry"],
  [6, "D01", "EmptyRow"],
  [8, "D01 B", "DuplicateRow"],
  [7, "D21643 C", "MissingBroadRow"],
  [7, "D01643 C ", "UnreadableLine"],
  [7, "D01643 0", "UnreadableLine"],
  [8, "D10 B", "EntryDoesNotFit"],
  [8, "K11 B", "EntryDoesNotFit"],
  [6, "A01 AB", "EntryDoesNotFit"],
]

it.each(changes)("refuses line %i with spelling %s as %s", (line, replacement, tag) => {
  const edited = simple.map((text, index) => index === line - 1 ? replacement : text)
  expect(decodeLikelyResults(fileText(edited)))
    .toEqual(Result.fail({ _tag: tag, lineNumber: line }))
})

const shapeChanges: ReadonlyArray<readonly [string, string]> = [
  ["X1/1B", "D00"], ["X1,X2/B", "D01"], ["X1,X2/11", "D01"],
  ["X1,2/1B", "D01"], ["X1,X2/2B", "D01"], ["1,X2/1B", "D01"],
  ["X1,2|second", "D01"], ["-,2", "K01"], ["-,2|second", "D01"],
]
it.each(shapeChanges)("refuses entry %s under situation %s", (entry, key) => {
  expect(decodeLikelyResults(fileText([notice, "likely-results 1 1 1", entry, key + " A"])))
    .toEqual(Result.fail({ _tag: "EntryDoesNotFit", lineNumber: 4 }))
})

it("refuses a runner row with fielders even when its broad row exists", () => {
  const text = fileText([notice, "likely-results 1 1 2", "-,2|second", "K01 A", "K016 A"])
  expect(decodeLikelyResults(text)).toEqual(Result.fail({ _tag: "EntryDoesNotFit", lineNumber: 5 }))
})

const codeUnit = Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 0, maximum: 0xffff,
})))
const arbitraryText = Arbitrary.map(Arbitrary.array(codeUnit, { maxLength: 80 }),
  (units) => String.fromCharCode(...units))

it.prop("returns a result for arbitrary UTF-16 text and arbitrary file bodies",
  [arbitraryText, Arbitrary.schema(Schema.String)], ([text, body]) => {
    const texts = [text, fileText([notice, "likely-results 1 1 1", text, body])]
    for (const sample of texts) {
      const decoded = decodeLikelyResults(sample)
      if (Result.isFailure(decoded)) expect(decoded.failure.lineNumber).toBeGreaterThan(0)
      else expect(Array.isArray(decoded.success)).toBe(true)
    }
  })

it("refuses every one-line removal and repetition", () => {
  for (const [index, line] of simple.entries()) {
    const earlier = simple.slice(0, index)
    const later = simple.slice(index + 1)
    expect(Result.isFailure(decodeLikelyResults(fileText([...earlier, ...later])))).toBe(true)
    expect(Result.isFailure(decodeLikelyResults(fileText([...earlier, line, line, ...later])))).toBe(true)
  }
})

it("refuses every cut of 1 to 200 characters from a complete file", () => {
  const table = largeSample(false, false,
    [place(plate.Second), place(plate.Third), place(plate.HomePlate)])
  const encoded = encodeLikelyResults(table)
  assert(Result.isSuccess(encoded))
  const text = encoded.success
  expect(decodeLikelyResults(text)).toEqual(Result.succeed(table))
  for (let removed = 1; removed <= 200; removed++) {
    const shortened = text.slice(0, -removed)
    const refusal = shortened.endsWith("\n") ?
      { _tag: "CountMismatch", lineNumber: 2 } :
      { _tag: "MissingFinalLf", lineNumber: shortened.split("\n").length }
    const description = `cut of ${String(removed)} characters`
    expect(decodeLikelyResults(shortened), description)
      .toEqual(Result.fail(refusal))
  }
})
