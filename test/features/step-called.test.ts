import { assert, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import {
  CallBeforePlay, CalledGameTied, CalledWithVisitorsLeadUnanswered,
  EventAfterGameEnded, GameNotYetOfficial,
} from "../../src/domain/ending-refusals.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { DefenseIncomplete } from "../../src/domain/lineup-refusals.ts"
import { ball, between, play, stolenBase, strikeout } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { codesOf } from "../support/resolved.ts"
import { applied, at, played, seeded } from "../support/step.ts"
import {
  expectRows, rowsOf, stateAfterLedger, type Expected,
} from "../support/step-rows.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import {
  calledForWeather, prefixA, prefixB, prefixC, prefixD,
} from "../support/worked/section-13-8.ts"
import { baltimoreOrder, detroitOrder } from "../support/worked/setup.ts"

const { Bottom, Top } = Half.enums
const call = at("99@A#0", calledForWeather)
const fifth = { inning: 5, half: Bottom }
const official = (inning: number, half: Half, outs = 0) =>
  new GameNotYetOfficial({ event: call.ref, inning, half, outs })
const scoreOf = (visitors: number, home: number) =>
  ({ [Team.enums.VisitingTeam]: visitors, [Team.enums.HomeTeam]: home })
const tied = (runs: number) =>
  new CalledGameTied({ event: call.ref, score: scoreOf(runs, runs) })
const called = {
  _tag: GameStatusTag.enums.GameEnded,
  reason: GameEndReason.enums.Called,
  callReason: calledForWeather.reason,
}

const prefixRow = (index: number, homeScored: boolean): Expected => {
  const scored = homeScored && index >= 3
  const strikeouts = index + (scored ? 0 : 1)
  const half = Math.floor(strikeouts / 3)
  const inning = Math.floor(half / 2) + 1
  const outs = strikeouts % 3
  const top = half % 2 === 0
  const slot = (inning - 1) * 3 + outs + (!top && scored ? 1 : 0)
  const due = (top ? detroitOrder : baltimoreOrder)[slot % 9] ?? ""
  return [
    `${String(index + 2)}@A#0`, `${top ? "T" : "B"}${String(inning)}`, outs,
    "- - -", scored ? "0-1" : "0-0", due, "0-0",
  ]
}

it("checks the fields of every recorded row in the four call prefixes", () => {
  const common = Array.from({ length: 31 }, (_, i) => prefixRow(i, true))
  expectRows(rowsOf(prefixB), Array.from({ length: 12 }, (_, i) =>
    prefixRow(i, false)))
  expectRows(rowsOf(prefixA), [
    ...common, ["33@A#0", "T6", 0, "- - -", "0-1", "d7", "0-0"],
  ])
  const c = rowsOf(prefixC)
  expectRows(c, [
    ...common, ["33@A#0", "T6", 0, "d7 - -", "0-1", "d8", "0-0"],
    ["34@A#0", "T6", 0, "- - -", "2-1", "d9", "0-0"],
  ])
  const d = rowsOf(prefixD)
  expectRows(d, [
    ...common, ["33@A#0", "T6", 0, "- - -", "1-1", "d8", "0-0"],
  ])
  const batter = RunnerOrigin.enums.Batter
  const homeRuns = [c[3], c.at(-1), d.at(-1)]
  const readings = homeRuns.map((row) =>
    row !== undefined && Result.isSuccess(row.result)
      ? codesOf(row.result.success) : assert.fail("expected home run"))
  expect(readings).toEqual([
    { [batter]: "H" }, { [batter]: "H", [Base.enums.First]: "H" },
    { [batter]: "H" },
  ])
  for (const row of [...c, ...d, ...rowsOf(prefixB)]) {
    if (Result.isFailure(row.result)) assert.fail("expected applied row")
    else expect(row.result.success.after.status).toEqual({
      _tag: GameStatusTag.enums.InProgress,
    })
  }
})

it("applies only the status change in section 13.8 prefix A", () => {
  const before = stateAfterLedger(prefixA.slice(0, -1))
  expect(before).toMatchObject({ inning: 6, half: Top, outs: 0,
    score: scoreOf(0, 1), status: { _tag: GameStatusTag.enums.InProgress } })
  expect(stateAfterLedger(prefixA)).toEqual({ ...before, status: called })
})

it("refuses the three unwritten calls in section 13.8", () => {
  const b = at("14@A#0", calledForWeather)
  const c = at("35@A#0", calledForWeather)
  const d = at("34@A#0", calledForWeather)
  refuses(stateAfterLedger(prefixB), b, new GameNotYetOfficial({
    event: b.ref, inning: 3, half: Top, outs: 0,
  }))
  refuses(stateAfterLedger(prefixC), c, new CalledWithVisitorsLeadUnanswered({
    event: c.ref, inning: 6, half: Top, inningStartScore: scoreOf(0, 1),
    score: scoreOf(2, 1),
  }))
  refuses(stateAfterLedger(prefixD), d, new CalledGameTied({
    event: d.ref, score: scoreOf(1, 1),
  }))
})

it("calls the bottom of the fifth with home ahead and refuses a visitor lead",
  () => {
    const state = seeded({ ...fifth, score: [0, 1] })
    expect(applied(state, call).after).toEqual({ ...state, status: called })
    refuses(seeded({ ...fifth, score: [1, 0] }), call, official(5, Bottom))
  })

it("distinguishes a tie made in the fifth from a tie carried into it", () => {
  const state = seeded({ ...fifth, score: [1, 1] })
  refuses({ ...state, inningStartScore: scoreOf(1, 0) }, call, tied(1))
  refuses({ ...state, inningStartScore: scoreOf(1, 1) },
    call, official(5, Bottom))
})

it("calls a home lead and refuses a tie or an unanswered lead in the sixth",
  () => {
    let next = stateAfterLedger(prefixC)
    const apply = (make: (batter: string) => Parameters<typeof at>[1]) => {
      const event = at("98@A#0", make(next.plateAppearance.batter))
      const result = applied(next, event)
      next = result.after
      return result
    }
    const homer = (batter: string) => play(BatterResult.enums.HomeRun, batter)
    const batter = RunnerOrigin.enums.Batter
    expect(codesOf(apply(homer))).toEqual({ [batter]: "H" })
    for (let outs = 0; outs < 3; outs += 1) apply(strikeout)
    expect(codesOf(apply(homer))).toEqual({ [batter]: "H" })
    refuses(next, call, new CalledWithVisitorsLeadUnanswered({
      event: call.ref, inning: 6, half: Bottom,
      inningStartScore: scoreOf(0, 1), score: scoreOf(3, 2),
    }))
    expect(codesOf(apply(homer))).toEqual({ [batter]: "H" })
    refuses(next, call, tied(3))
    expect(codesOf(apply(homer))).toEqual({ [batter]: "H" })
    expect(next.score).toEqual(scoreOf(3, 4))
    expect(applied(next, call).after).toEqual({ ...next, status: called })
  })

it("distinguishes a visitors' lead carried into the seventh", () => {
  const before = seeded({ inning: 7, score: [2, 1] })
  const inherited = { ...before, inningStartScore: scoreOf(2, 1) }
  expect(applied(inherited, call).after)
    .toEqual({ ...inherited, status: called })
  refuses(before, call, new CalledWithVisitorsLeadUnanswered({
    event: call.ref, inning: 7, half: Top, inningStartScore: scoreOf(0, 0),
    score: scoreOf(2, 1),
  }))
})

it("checks for an owed play before checking whether the game is official",
  () => {
    refuses(played({}, ball, ball, ball, ball), call, new CallBeforePlay({
      event: call.ref, pending: PendingResult.enums.FourthBall,
    }))
  })

it("checks the game ending before the play owed on the last pitch", () => {
  const ended = played({
    inning: 9, half: Bottom, bases: { [Base.enums.Third]: "b9" },
  }, ball, ball, ball, ball, between([stolenBase(PlateBase.enums.HomePlate)]))
  expect(ended.plateAppearance.pending).toBe(PendingResult.enums.FourthBall)
  refuses(ended, call, new EventAfterGameEnded({ event: call.ref }))
})

it("checks the end before defense vacancies on a field action", () => {
  const { Catcher, Pitcher } = FieldingPosition.enums
  const before = played({ inning: 6, score: [0, 1] },
    substitute(Team.enums.HomeTeam, "b7", fielder(Pitcher), 7))
  const pitch = at("98@A#0", ball)
  refuses(before, pitch, new DefenseIncomplete({
    event: pitch.ref, team: Team.enums.HomeTeam, positions: [Catcher],
  }))
  const ended = applied(before, call).after
  refuses(ended, pitch, new EventAfterGameEnded({ event: pitch.ref }))
})
