// The worked examples of design sections 13.1 and 13.2, driven through
// `step` from T03's fixtures, with every state field each table shows
// (coordinator ruling R1, item 8). Each prefix is asserted from the
// first pitch, and the plays after it also from a state built by
// `seeded`, as T04 did; the whole ledgers from the first pitch are in
// ./step-worked-start.test.ts. Sections 13.3, 13.7 and 13.10 are in
// ./step-worked-later.test.ts.
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { ThirdOutKind } from "../../src/domain/plays.ts"
import * as s1 from "../support/worked/section-13-1.ts"
import * as s2 from "../support/worked/section-13-2.ts"
import { thirdOut, thirdOutOf } from "../support/resolved.ts"
import {
  eventsFrom,
  expectRows,
  rowsFrom,
  rowsOf,
  viewAfter,
  type Expected,
} from "../support/step-rows.ts"
import { eventRef, seeded, view } from "../support/step.ts"

/**
 * The state of ruling C1: B1, one out, Dwyer on second, Lowenstein on
 * first, Murray up.
 */
const rulingC1 = seeded({
  half: Half.enums.Bottom,
  outs: 1,
  bases: { [Base.enums.First]: "b3", [Base.enums.Second]: "b2" },
  due: { [Team.enums.VisitingTeam]: 4, [Team.enums.HomeTeam]: 4 },
})

/** A runner who reached a base, with nothing stated. */
const reachedBy = (runner: string, base: Base) =>
  Option.some({
    runner,
    destination: { _tag: DestinationKind.enums.Reached, base },
    stated: Option.none(),
  })

/** Section 13.1's prefix, `2@A#0` to `7@A#0`, from the first pitch. */
const prefixRows: ReadonlyArray<Expected> = [
  ["2@A#0", "T1", 1, "- - -", "0-0", "d2", "0-0"],
  ["3@A#0", "T1", 2, "- - -", "0-0", "d3", "0-0"],
  ["4@A#0", "B1", 0, "- - -", "0-0", "bumba001", "0-0"],
  ["5@A#0", "B1", 1, "- - -", "0-0", "b2", "0-0"],
  ["6@A#0", "B1", 1, "b2 - -", "0-0", "b3", "0-0"],
  ["7@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "0-0"],
]

describe("section 13.1, box 4: the prefix", () => {
  it("every row from the first pitch, Bumbry's strikeout at 5@A", () => {
    expectRows(rowsOf(s1.prefix), prefixRows)
    expect(viewAfter(rowsOf(s1.prefix)[5])).toEqual(view(rulingC1))
  })

  it("the seeded state is the state of ruling C1", () => {
    expect(view(rulingC1)).toEqual({
      inn: "B1",
      out: 1,
      bases: "b3 b2 -",
      score: "0-0",
      due: "murre001",
      count: "0-0",
    })
  })
})

describe("section 13.1, box 4: a passed ball, then Murray's walk", () => {
  it("first ledger: every row", () => {
    expectRows(rowsFrom(rulingC1, eventsFrom(s1.boxFour, 8)), [
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["8@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "1-0"],
      ["9@A#0", "B1", 1, "- b3 b2", "0-0", "murre001", "2-0"],
      ["9@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "3-0"],
      ["9@A#2", "B1", 1, "- b3 b2", "0-0", "murre001", "4-0"],
      ["9@A#3", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
  })

  it("first ledger: the batter to first, the unforced runners stay", () => {
    const rows = rowsFrom(rulingC1, eventsFrom(s1.boxFour, 8))
    const walk = rows[5]?.result
    expect(walk && Result.isSuccess(walk)).toBe(true)
    if (walk && Result.isSuccess(walk)) {
      const resolution = Option.getOrUndefined(walk.success.resolution)
      const outcomes = resolution?.play.outcomes
      expect(outcomes?.[RunnerOrigin.enums.Batter]).toEqual(
        reachedBy("murre001", Base.enums.First),
      )
      expect(outcomes?.[Base.enums.Second]).toEqual(
        reachedBy("b3", Base.enums.Second),
      )
      expect(outcomes?.[Base.enums.Third]).toEqual(
        reachedBy("b2", Base.enums.Third),
      )
    }
  })

  it("the corrected ledger: the called strike inside 9@A, every row", () => {
    const rows = rowsFrom(rulingC1, eventsFrom(s1.boxFourCorrected, 8))
    expectRows(rows, [
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["8@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "1-0"],
      ["9@A#0 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "2-0"],
      ["9@A#1 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "2-1"],
      ["9@A#2 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "3-1"],
      ["9@A#3 (10@A)", "B1", 1, "- b3 b2", "0-0", "murre001", "4-1"],
      ["9@A#4 (10@A)", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
    expect(rows[2]?.ref).toEqual(eventRef("9@A#0 (10@A)"))
  })

  it("the signaled walk at 1-1: Lowenstein to second, Dwyer to third", () => {
    const events = eventsFrom(s1.signaledWalk, 8)
    const rows = rowsFrom(rulingC1, events)
    expectRows(rows, [
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["9@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-1"],
      ["10@A#0", "B1", 1, "murre001 b3 b2", "0-0", "ripkc001", "0-0"],
    ])
    const before = rows[1]?.result
    const count =
      before && Result.isSuccess(before) && view(before.success.after).count
    expect(count).toBe("1-1")
  })
})

/** The state after D3's single in section 13.2: two out, D3 on first. */
const afterD3Single = seeded({
  outs: 2,
  bases: { [Base.enums.First]: "d3" },
  due: { [Team.enums.VisitingTeam]: 4 },
})

describe("section 13.2: a caught stealing for the third out", () => {
  it("every row from the first pitch, the third out a time play", () => {
    const rows = rowsOf(s2.caughtStealing)
    expectRows(rows, [
      ["2@A#0", "T1", 1, "- - -", "0-0", "d2", "0-0"],
      ["3@A#0", "T1", 2, "- - -", "0-0", "d3", "0-0"],
      ["4@A#0", "T1", 2, "d3 - -", "0-0", "d4", "0-0"],
      ["5@A#0", "T1", 2, "d3 - -", "0-0", "d4", "1-0"],
      ["6@A#0", "T1", 2, "d3 - -", "0-0", "d4", "1-1"],
      ["7@A#0", "T1", 2, "d3 - -", "0-0", "d4", "2-1"],
      ["7@A#1", "B1", 0, "- - -", "0-0", "bumba001", "0-0"],
    ])
    const last = rows[6]?.result
    if (last === undefined || Result.isFailure(last)) {
      return expect.unreachable("the caught stealing was refused")
    }
    expect(last.success.after.due[Team.enums.VisitingTeam]).toBe(4)
    expect(thirdOutOf(last.success)).toEqual(
      thirdOut(Base.enums.First, ThirdOutKind.enums.TimePlay),
    )
  })

  it("every row, from the seeded state after D3's single", () => {
    expect(view(afterD3Single)).toEqual({
      inn: "T1",
      out: 2,
      bases: "d3 - -",
      score: "0-0",
      due: "d4",
      count: "0-0",
    })
    const rows = rowsFrom(afterD3Single, eventsFrom(s2.caughtStealing, 5))
    expectRows(rows, [
      ["5@A#0", "T1", 2, "d3 - -", "0-0", "d4", "1-0"],
      ["6@A#0", "T1", 2, "d3 - -", "0-0", "d4", "1-1"],
      ["7@A#0", "T1", 2, "d3 - -", "0-0", "d4", "2-1"],
      ["7@A#1", "B1", 0, "- - -", "0-0", "bumba001", "0-0"],
    ])
    const last = rows[3]?.result
    if (last && Result.isSuccess(last)) {
      expect(last.success.after.due[Team.enums.VisitingTeam]).toBe(4)
      const resolution = Option.getOrUndefined(last.success.resolution)
      expect(resolution?.thirdOut).toEqual(
        Option.some({
          origin: Option.some(Base.enums.First),
          kind: Option.some(ThirdOutKind.enums.TimePlay),
        }),
      )
    } else {
      expect.unreachable("the caught stealing was refused")
    }
  })
})
