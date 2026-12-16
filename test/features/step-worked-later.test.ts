// The worked examples of design sections 13.3, 13.7 and 13.10, driven
// through `step` from T03's fixtures from the first pitch, with every
// state field each table shows (coordinator ruling R1, item 8). Section
// 13.3 is asserted through 7@B#0, then T05's refusal at 7@B#1. Sections
// 13.1 and 13.2 are in ./step-worked.test.ts.
import { describe, expect, it } from "@effect/vitest"
import * as s3 from "../support/worked/section-13-3.ts"
import * as s7 from "../support/worked/section-13-7.ts"
import * as s10 from "../support/worked/section-13-10.ts"
import {
  countsOf,
  expectRows,
  refusedForT05,
  rowsOf,
  viewAfter,
} from "../support/step-rows.ts"

/** The view of every row of 13.10's first ledger, its count left out. */
const firstAtBat = {
  inn: "T1",
  out: 0,
  bases: "- - -",
  score: "0-0",
  due: "d1",
  count: "",
}

describe("section 13.3: a plate appearance paused at 2-1, handed off", () => {
  it("device A's ledger replays to 2-1 with D1 at the plate", () => {
    expectRows(rowsOf(s3.onDeviceA), [
      ["2@A#0", "T1", 0, "- - -", "0-0", "d1", "1-0"],
      ["3@A#0", "T1", 0, "- - -", "0-0", "d1", "1-1"],
      ["4@A#0 (5@A)", "T1", 0, "- - -", "0-0", "d1", "2-1"],
    ])
  })

  it("the handed-off ledger through 7@B#0, then T05's refusal at 7@B#1", () => {
    const rows = rowsOf(s3.handedOff)
    expectRows(rows.slice(0, 5), [
      ["2@A#0", "T1", 0, "- - -", "0-0", "d1", "1-0"],
      ["3@A#0", "T1", 0, "- - -", "0-0", "d1", "1-1"],
      ["4@A#0 (5@A)", "T1", 0, "- - -", "0-0", "d1", "2-1"],
      ["6@B#0", "T1", 0, "- - -", "0-0", "d1", "2-2"],
      ["7@B#0", "T1", 0, "- - -", "0-0", "d1", "2-2"],
    ])
    expect(rows.length).toBe(6)
    expect(rows[5]?.result).toEqual(refusedForT05("7@B#1"))
  })
})

describe("section 13.7: undo of a correction and across a handoff", () => {
  it("every row of the final sequence: T1, no outs, D1 at the plate", () => {
    expectRows(rowsOf(s7.undoAcrossHandoff), [
      ["2@A#0", "T1", 0, "- - -", "0-0", "d1", "1-0"],
      ["3@A#0", "T1", 0, "- - -", "0-0", "d1", "1-1"],
      ["4@A#0", "T1", 0, "- - -", "0-0", "d1", "1-2"],
      ["7@B#0", "T1", 0, "- - -", "0-0", "d1", "2-2"],
    ])
  })

  it.each([
    [2, "1-0"],
    [3, "1-1"],
    [4, "1-2"],
    [5, "2-1"],
    [6, "2-0"],
    [7, "3-0"],
    [8, "3-1"],
    [9, "2-2"],
  ])("the count after entry %i@A or @B is %s", (entries, count) => {
    const rows = rowsOf(s7.undoAcrossHandoff.slice(0, entries))
    expect(viewAfter(rows[rows.length - 1]).count).toBe(count)
  })
})

describe("section 13.10: inserts around the first event, a retraction", () => {
  it.each([
    [2, "1-0"],
    [3, "1-0, 1-1"],
    [4, "1-0, 1-1, 1-2"],
    [5, "1-0, 2-0, 2-1, 2-2"],
    [6, "1-0, 2-0, 2-1, 2-2, 2-2"],
    [7, "1-0, 2-0, 3-0, 3-1, 3-2, 3-2"],
    [8, "1-0, 2-0, 3-0, 3-1, 3-2"],
    [9, "1-0, 2-0, 3-0, 3-1, 3-2, 3-2"],
    [10, "1-0, 2-0, 3-0, 3-1, 3-2, 3-2, 3-2"],
    [11, "1-0, 2-0, 3-0, 3-1, 3-2, 3-2, 3-2, 3-2"],
    [12, "1-0, 2-0, 3-0, 3-1, 3-2, 3-2, 3-2, 3-2, 3-2"],
  ])("first ledger through entry %i@A: counts %s, D1 up", (entries, counts) => {
    const ledger = s10.firstLedger.slice(0, entries)
    expect(countsOf(ledger)).toBe(counts)
    for (const row of rowsOf(ledger)) {
      expect({ ...viewAfter(row), count: "" }).toEqual(firstAtBat)
    }
  })

  it.each([
    [2, "1-0"],
    [3, "1-0, 1-1"],
    [4, "1-0, 2-0, 2-1"],
    [5, "1-0, 2-0, 2-1, 2-2"],
  ])("second ledger through entry %i@A: counts %s", (entries, counts) => {
    expect(countsOf(s10.secondLedger.slice(0, entries))).toBe(counts)
  })
})
