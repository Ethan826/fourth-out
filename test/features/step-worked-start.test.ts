// Worked examples of design section 13 as whole ledgers, from `start`
// through every recorded event (coordinator ruling R1, items 5 and 11):
// section 13.1's three ledgers; section 13.2's batter left at the plate,
// who opens Detroit's next half; section 13.4's passed-ball correction
// and its single-to-triple correction, each in both versions; and
// section 13.8's prefix C through the home run at 34@A#0.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { ThirdOutKind } from "../../src/domain/plays.ts"
import { RunnerNotOnBase } from "../../src/features/step.ts"
import { strikeout } from "../support/plays.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"
import {
  expectRows,
  rowsOf,
  stateAfterLedger,
  type Expected,
  type Row,
} from "../support/step-rows.ts"
import { after, at, eventRef, view } from "../support/step.ts"
import * as s1 from "../support/worked/section-13-1.ts"
import * as s2 from "../support/worked/section-13-2.ts"
import * as s4 from "../support/worked/section-13-4.ts"
import * as s8 from "../support/worked/section-13-8.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums

/** Section 13.1's prefix, `2@A#0` to `7@A#0`. */
const prefixRows: ReadonlyArray<Expected> = [
  ["2@A#0", "T1", 1, "- - -", "0-0", "d2", "0-0"],
  ["3@A#0", "T1", 2, "- - -", "0-0", "d3", "0-0"],
  ["4@A#0", "B1", 0, "- - -", "0-0", "bumba001", "0-0"],
  ["5@A#0", "B1", 1, "- - -", "0-0", "b2", "0-0"],
  ["6@A#0", "B1", 1, "b2 - -", "0-0", "b3", "0-0"],
  ["7@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "0-0"],
]

/** The applied result of a row, or a failure of the test. */
const appliedAt = (row: Row | undefined) => {
  if (row === undefined) return expect.unreachable("no row")
  const result = row.result
  return Result.isSuccess(result)
    ? result.success
    : expect.unreachable("the row was refused")
}

describe("section 13.1 from the first pitch", () => {
  it("the first ledger, every row", () => {
    expectRows(rowsOf(s1.boxFour), [
      ...prefixRows,
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["8@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "1-0"],
      ["9@A#0", "B1", 1, "- b3 b2", "0-0", "murre001", "2-0"],
      ["9@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "3-0"],
      ["9@A#2", "B1", 1, "- b3 b2", "0-0", "murre001", "4-0"],
      ["9@A#3", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
  })

  it("the corrected ledger, every row", () => {
    expectRows(rowsOf(s1.boxFourCorrected), [
      ...prefixRows,
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["8@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "1-0"],
      ["9@A#0 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "2-0"],
      ["9@A#1 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "2-1"],
      ["9@A#2 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "3-1"],
      ["9@A#3 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "4-1"],
      ["9@A#4 (10@A)", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
  })

  it("the signaled walk at 1-1, every row", () => {
    expectRows(rowsOf(s1.signaledWalk), [
      ...prefixRows,
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["9@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-1"],
      ["10@A#0", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
  })
})

describe("section 13.2: D4, left at the plate, leads off the second", () => {
  it("after three Baltimore strikeouts, D4 bats at 0-0 in the second", () => {
    const state = after(
      stateAfterLedger(s2.caughtStealing),
      at("8@A#0", strikeout("bumba001")),
      at("9@A#0", strikeout("b2")),
      at("10@A#0", strikeout("b3")),
    )
    expect(view(state)).toEqual({
      inn: "T2",
      out: 0,
      bases: "- - -",
      score: "0-0",
      due: "d4",
      count: "0-0",
    })
  })
})

describe("section 13.4 from the first pitch", () => {
  it("the passed ball refused after the fly-out correction", () => {
    const rows = rowsOf(s4.flyOutCorrection)
    expectRows(rows.slice(0, 7), [
      ...prefixRows.slice(0, 5),
      ["7@A#0 (10@A)", "B1", 2, "b2 - -", "0-0", "murre001", "0-0"],
      ["8@A#0", "B1", 2, "b2 - -", "0-0", "murre001", "1-0"],
    ])
    expect(rows[7]?.result).toEqual(
      Result.fail(
        new RunnerNotOnBase({ event: eventRef("8@A#1"), origin: Second }),
      ),
    )
  })

  it("the passed ball removed: the walk forces both runners", () => {
    const rows = rowsOf(s4.passedBallRemoved)
    expectRows(rows, [
      ...prefixRows,
      ["8@A#0 (10@A)", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["9@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "2-0"],
      ["9@A#1", "B1", 1, "b3 b2 -", "0-0", "murre001", "3-0"],
      ["9@A#2", "B1", 1, "b3 b2 -", "0-0", "murre001", "4-0"],
      ["9@A#3", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
    expect(codesOf(appliedAt(rows[10]))).toEqual({
      [B]: "1",
      [First]: "2",
      [Second]: "3",
    })
  })

  it("the imported ledger: the run before the tag counts", () => {
    const rows = rowsOf(s4.imported)
    expectRows(rows, [
      ["2@A#0", "T1", 0, "d1 - -", "0-0", "d2", "0-0"],
      ["3@A#0", "T1", 1, "d1 - -", "0-0", "d3", "0-0"],
      ["4@A#0", "T1", 1, "d3 d1 -", "0-0", "d4", "0-0"],
      ["5@A#0", "T1", 2, "d3 d1 -", "0-0", "d5", "0-0"],
      ["6@A#0", "B1", 0, "- - -", "1-0", "bumba001", "0-0"],
    ])
    expect(thirdOutOf(appliedAt(rows[4]))).toEqual(
      thirdOut(First, ThirdOutKind.enums.TimePlay),
    )
  })

  it("after the triple: the walk leaves D1 on third, 6@A#0 refused", () => {
    const rows = rowsOf(s4.importedThenTriple)
    expectRows(rows.slice(0, 4), [
      ["2@A#0 (7@A)", "T1", 0, "- - d1", "0-0", "d2", "0-0"],
      ["3@A#0", "T1", 1, "- - d1", "0-0", "d3", "0-0"],
      ["4@A#0", "T1", 1, "d3 - d1", "0-0", "d4", "0-0"],
      ["5@A#0", "T1", 2, "d3 - d1", "0-0", "d5", "0-0"],
    ])
    expect(codesOf(appliedAt(rows[2]))).toEqual({ [B]: "1", [Third]: "3" })
    expect(rows[4]?.result).toEqual(
      Result.fail(
        new RunnerNotOnBase({ event: eventRef("6@A#0"), origin: Second }),
      ),
    )
  })
})

describe("section 13.8, prefix C: the home run's award in replay", () => {
  it("every row applied; the last three as the table shows", () => {
    const rows = rowsOf(s8.prefixC)
    expect(rows.length).toBe(33)
    expectRows(rows.slice(30), [
      ["32@A#0", "T6", 0, "- - -", "0-1", "d7", "0-0"],
      ["33@A#0", "T6", 0, "d7 - -", "0-1", "d8", "0-0"],
      ["34@A#0", "T6", 0, "- - -", "2-1", "d9", "0-0"],
    ])
    expect(codesOf(appliedAt(rows[32]))).toEqual({ [B]: "H", [First]: "H" })
  })
})
