import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { ExportRecordKind } from "../../src/domain/export.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { headerOf } from "../../tools/chadwick/export-input.ts"
import { pairPlays } from "../../tools/chadwick/export-pair.ts"
import { checkExport } from "../../tools/chadwick/export-check.ts"
import type { PreparedGame } from "../../tools/chadwick/export-types.ts"
import { matchedPlay } from "../../tools/chadwick/input.ts"
import { ledgerOf } from "../support/export.ts"
import { ball, comment, play } from "../support/plays.ts"
import { originalFixture, originalPrepared, pairedAt, preparedOf, recordsOf,
  stubRows } from "./export-fixtures.ts"

it("reads the header from the actual id, date and number records", () => {
  const records = recordsOf("id,BAL202302280\ninfo,date,2023/02/28\ninfo,number,2")
  expect(headerOf(records)).toEqual(Result.succeed({
    id: "BAL202302280", date: { year: 2023, month: 2, day: 28 }, number: 2,
  }))
})

it.each([
  "info,number,0", "info,date,2023/02/29\ninfo,number,0",
  "info,date,2023/02/28", "info,date,2023/02/28\ninfo,number,3",
  "info,date,2023/02/28\ninfo,number,",
])("refuses the missing or invalid header %s", (info) => {
  expect(Result.isFailure(headerOf(recordsOf("id,BAL202302280\n" + info))))
    .toBe(true)
})

it("pairs non-NP lines and the exact original record after a substitution", () => {
  const prepared = originalPrepared()
  const rows = stubRows(prepared)
  const paired = pairPlays(prepared, rows)
  assert(Result.isSuccess(paired))
  expect(prepared.text).toContain(",NP\nsub,h10,")
  expect(paired.success.plays).toHaveLength(rows.length)
  const first = paired.success.plays[0]
  assert(first !== undefined)
  const original = originalFixture()
  expect(first.evidence).toMatchObject({
    game: "TEST2023001", originalEventId: "1", exportedEventId: "1",
    originalLineNumber: 27, originalLine: "play,1,0,v1,10,BX,S",
    exportedLine: "play,1,0,v1,10,B.X,S.B-1",
  })
  expect(first.original).toEqual(original.rows[0])
  expect(first.record.sources.map(({ item }) => item)).toEqual([2, 3])
  expect([...prepared.originals.values()][0]?.record.fields)
    .toEqual(["play", "1", "0", "v1", "10", "BX", "S"])
})

it("reports missing original play provenance ahead of row mismatches", () => {
  const prepared = originalPrepared()
  const rows = stubRows(prepared)
  const missing = { ...prepared, originals: new Map() }
  expect(checkExport(missing, rows)).toMatchObject({
    kind: "originalPlayMissing", detail: { kind: "originalPlayMissing" },
  })
  expect(checkExport(missing, rows.slice(1)).kind).toBe("originalPlayMissing")
})

it("refuses extra, missing, foreign, repeated, skipped and reordered rows", () => {
  const prepared = originalPrepared()
  const rows = stubRows(prepared)
  const first = rows[0]
  const second = rows[1]
  assert(first !== undefined && second !== undefined)
  const cases = [
    [...rows, first], rows.slice(1),
    [{ ...first, GAME_ID: "foreign" }, ...rows.slice(1)],
    [first, { ...second, EVENT_ID: "1" }, ...rows.slice(2)],
    [first, { ...second, EVENT_ID: "3" }, ...rows.slice(2)],
    [second, first, ...rows.slice(2)],
  ]
  for (const changed of cases) {
    expect(checkExport(prepared, changed).kind).toBe("rowsDoNotMatch")
  }
})

const withRecords = (
  prepared: PreparedGame,
  records: PreparedGame["export"]["projection"]["records"],
): PreparedGame => ({
  ...prepared, export: { ...prepared.export,
    projection: { ...prepared.export.projection, records } },
})

it("reports the first projection refusal when two records are faulty", () => {
  const prepared = originalPrepared()
  const rows = stubRows(prepared)
  const file = recordsOf(prepared.text)
  const indices = file.records.flatMap((line, index) =>
    matchedPlay(line) ? [index] : [])
  const [first, second] = indices
  assert(first !== undefined && second !== undefined)
  const records = prepared.export.projection.records
  const broken = (breakFirst: boolean) => records.map((record, index) => {
    if (!Predicate.isTagged(record, ExportRecordKind.enums.Play)) return record
    if (index === second) return { ...record, sources: [] }
    if (!breakFirst || index !== first) return record
    return { ...record, sources: record.sources.map((source) =>
      ({ ...source, item: 999 })) }
  })
  expect(pairPlays(withRecords(prepared, broken(true)), rows)).toMatchObject({
    failure: { kind: "exportSourceNotApplied", recordIndex: first },
  })
  expect(pairPlays(withRecords(prepared, broken(false)), rows)).toMatchObject({
    failure: { kind: "exportPlaySourceInvalid", recordIndex: second },
  })
})

it("uses the NP pitch for one appearance and clears it before the next", () => {
  const prepared = preparedOf(ledgerOf(ball, comment("note"),
    play(BatterResult.enums.Single, "d1"), ball,
    play(BatterResult.enums.FieldedOut, "d2", {
      fielders: [FieldingPosition.enums.CenterField],
    })))
  const file = recordsOf(prepared.text)
  const second = file.records.findIndex((record) =>
    matchedPlay(record) && record.fields[3] === "d2")
  const records = prepared.export.projection.records.map((record, index) => {
    if (index !== second) return record
    assert(Predicate.isTagged(record, ExportRecordKind.enums.Play))
    const source = record.sources.at(-1)
    assert(source !== undefined)
    // Keep the written pitch and remove its source to expose a stale pitch.
    return { ...record, sources: [source] }
  })
  expect(second).toBeGreaterThan(0)
  expect(prepared.text).toContain("10,B,NP")
  const adjusted = withRecords(prepared, records)
  const rows = stubRows(adjusted)
  const first = pairedAt(adjusted, rows, 0)
  const next = pairedAt(adjusted, rows, 1)
  expect(first.heldPitch).toBeUndefined()
  expect(first.count).toEqual(Option.some({ balls: 0, strikes: 0 }))
  expect(next.heldPitch).toBeUndefined()
  expect(next.count).toEqual(Option.some({ balls: 1, strikes: 0 }))
})
