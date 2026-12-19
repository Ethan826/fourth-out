import { assert, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { headerOf } from "../../tools/chadwick/export-input.ts"
import { pairPlays } from "../../tools/chadwick/export-pair.ts"
import { checkExport } from "../../tools/chadwick/export-check.ts"
import { originalFixture, originalPrepared, recordsOf, stubRows } from "./export-fixtures.ts"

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
