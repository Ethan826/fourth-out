import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import {
  DefenseIncomplete,
  NoPitchForRunnerPlay,
  NobodyToPinchFor,
  ReentryNotAllowed,
  SubstitutionBeforePlay,
  step,
} from "../../src/features/step.ts"
import { pickoffThrowControl } from "../support/controls.ts"
import {
  ball, observed, onPitch, passedBall, play, reached, strikeout, thrown,
} from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId, view } from "../support/step.ts"
import {
  battingSlot, fielder, lineupGame, lineupSetup, substitute,
} from "../support/substitutions.ts"

import { workedLineup } from "../support/worked-lineup.ts"

const { HomeTeam: H, VisitingTeam: V } = Team.enums
const { Catcher, LeftField, Pitcher } = FieldingPosition.enums
const { PinchHitter, PinchRunner } = SubstitutionRoleTag.enums
const { First, Second } = Base.enums
const pinch = at("4@A#0", substitute(V, "ph", { _tag: PinchHitter }, 1))
const pitch = at("5@A#0", ball)

it("a pinch hitter inherits 1–2 and the next batter opens at 0–0", () => {
  const count = at("2@A#0", observed(1, 2))
  const mid = after(lineupGame("none"), count, pinch)
  expect(view(mid)).toMatchObject({ due: "ph", count: "1-2" })
  const third = at("5@A#0", thrown(PitchOutcome.enums.SwingingStrike))
  const next = after(mid, third, at("6@A#0", strikeout("ph")))
  expect(view(next)).toMatchObject({ due: "v2", count: "0-0", out: 1 })
})

it.each([
  undefined, ball, pickoffThrowControl, thrown(PitchOutcome.enums.NoPitch),
])(
  "only participants who saw a pitch or play stay in the appearance record",
  (action) => {
    const start = lineupGame("separate")
    const count = at("2@A#0", observed(1, 2))
    const relief = at("3@A#0", substitute(H, "r1", fielder(Pitcher)))
    const open = after(start, count, relief, pinch)
    const active = action === undefined
      ? open : after(open, at("5@A#0", action))
    const pinchAgain = at("6@A#0", substitute(V, "ph2", {
      _tag: PinchHitter,
    }, 1))
    const reliefAgain = at("7@A#0", substitute(H, "r2", fielder(Pitcher)))
    const plate = after(active, pinchAgain, reliefAgain).plateAppearance
    const entered = {
      player: playerId("ph"), count: open.plateAppearance.count,
    }
    const pitched = { ...entered, player: playerId("r1") }
    expect(plate.batters).toEqual([
      ...(action === undefined ? [] : [entered]),
      { player: playerId("ph2"), count: active.plateAppearance.count },
    ])
    expect(plate.pitchers).toEqual([
      ...(action === undefined ? [] : [pitched]),
      { player: playerId("r2"), count: active.plateAppearance.count },
    ])
  },
)

it("a pinch runner inherits the reach reference, battery and override", () => {
  const start = lineupGame("separate")
  const double = at("2@A#0", play(BatterResult.enums.Double, "v1"))
  const override = at("3@A#0", {
    _tag: GameEventKind.enums.ResponsibilityOverride,
    base: Second,
    responsiblePitcher: "different",
  })
  const relief = at("4@A#0", substitute(H, "r1", fielder(Pitcher)))
  const catcher = at("5@A#0", substitute(H, "newc", fielder(Catcher), 1))
  const runner = at("6@A#0", substitute(V, "pr", { _tag: PinchRunner }, 1))
  const before = after(start, double, override, relief, catcher)
  expect(after(before, runner).bases[Second]).toEqual(Option.some({
    player: playerId("pr"),
    reachedOn: { _tag: ReachedOnTag.enums.ReachedOnPlay, event: double.ref },
    pitcher: Option.some(playerId("h10")),
    catcher: Option.some(playerId("h1")),
    responsiblePitcher: Option.some(playerId("different")),
  }))
  refuses(start, runner, new NobodyToPinchFor({
    event: runner.ref, team: V, player: playerId("pr"), slot: battingSlot(1),
  }))
})

it("a pinch hitter's vacancy matters when his team takes the field", () => {
  const game = workedLineup(lineupSetup("none"), {
    half: Half.enums.Bottom, outs: 2, due: { [H]: 6 },
  })
  const change = at("2@A#0", substitute(H, "ph", { _tag: PinchHitter }, 6))
  const open = game.apply(change)
  expect(open.lineups[H].fielders.leftField).toEqual(Option.none())
  const batting = game.apply(pitch)
  expect(batting.lineups[H].left).toContain("h6")
  game.apply(at("6@A#0", play(
    BatterResult.enums.FieldedOut, "ph",
  )))
  const first = at("7@A#0", ball)
  game.refuse(first, new DefenseIncomplete({
    event: first.ref, team: H, positions: [LeftField],
  }))
  const repair = at("9@A#0", substitute(H, "ph", fielder(LeftField), 6))
  const reentry = at("8@A#0", substitute(H, "h6", fielder(LeftField), 6))
  game.refuse(reentry, new ReentryNotAllowed({
    event: reentry.ref, team: H, player: playerId("h6"),
  }))
  game.apply(repair)
  expect(game.apply(at("10@A#0", ball)).lineups[H].fielders.leftField)
    .toEqual(Option.some(playerId("ph")))
})

it.each<readonly [number, number, PitchOutcome, PendingResult]>([
  [3, 0, PitchOutcome.enums.Ball, PendingResult.enums.FourthBall],
  [0, 2, PitchOutcome.enums.SwingingStrike, PendingResult.enums.ThirdStrike],
  [0, 0, PitchOutcome.enums.InPlay, PendingResult.enums.BallInPlay],
  [0, 0, PitchOutcome.enums.HitBatter, PendingResult.enums.PitchHitBatter],
])("a substitution at %s–%s is refused after %s",
  (balls, strikes, outcome, pending) => {
    const start = lineupGame("none")
    const count = at("2@A#0", observed(balls, strikes))
    const before = after(start, count, at("3@A#0", thrown(outcome)))
    refuses(before, pinch, new SubstitutionBeforePlay({
      event: pinch.ref, pending,
    }))
  })

it("a full count stays open and substitution breaks the on-pitch link", () => {
  const start = lineupGame("none", "none", { bases: { [First]: "v4" } })
  const before = after(start, at("2@A#0", observed(2, 2)), pitch)
  const advance = at("6@A#0", onPitch([passedBall], {
    [First]: reached(Second),
  }))
  expect(view(after(before, advance)).bases).toBe("- v4 -")
  const changed = after(before, pinch)
  expect(view(changed).count).toBe("3-2")
  expect(step(changed, advance)).toEqual(Result.fail(new NoPitchForRunnerPlay({
    event: advance.ref,
  })))
})
