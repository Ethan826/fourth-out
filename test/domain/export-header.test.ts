import { expect, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { ExportHeader } from "../../src/domain/export.ts"

const decode = Schema.decodeUnknownResult(ExportHeader)
const header = { id: "BAL202402290", date: { year: 2024, month: 2, day: 29 },
  number: 0 }

it("accepts the leap day and refuses nonexistent dates or invalid years", () => {
  expect(Result.isSuccess(decode(header))).toBe(true)
  for (const year of [2023, 999, 10000]) {
    expect(Result.isFailure(decode({ ...header, date: {
      ...header.date, year,
    } }))).toBe(true)
  }
  for (const date of [
    { year: 2024, month: 4, day: 31 }, { year: 2024, month: 0, day: 1 },
    { year: 2024, month: 1, day: 0 },
  ]) expect(Result.isFailure(decode({ ...header, date }))).toBe(true)
})

it("accepts only game numbers 0, 1 and 2 and nonempty IDs", () => {
  for (const number of [0, 1, 2]) {
    expect(Result.isSuccess(decode({ ...header, number }))).toBe(true)
  }
  for (const number of [-1, 3, 1.5]) {
    expect(Result.isFailure(decode({ ...header, number }))).toBe(true)
  }
  expect(Result.isFailure(decode({ ...header, id: "" }))).toBe(true)
})
