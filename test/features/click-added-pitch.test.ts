import { expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { RunnerPlayKind, RunnerPlayTiming } from "../../src/domain/plays.ts"
import {
  EventAfterGameEnded, PlayInconsistentWithPitch, RunnersOnOneBase,
} from "../../src/features/step.ts"
import { pitch, runnerPlay } from "../support/encoded.ts"
import { after, at, played } from "../support/step.ts"
import { act, expectAct, p, pitches, usual } from "./click-act-fixtures.ts"
import {
  B, First, H, Second, Third, balls, batting, buttons, expectedBatter,
  f, fielded, identity, kinds, marks, results, retired, safe,
} from "./click-fixtures.ts"

const ground = batting(retired(First))
const single = batting(safe(First))
const airAndGround = [
  { button: buttons.Ground, type: balls.Ground },
  { button: buttons.Fly, type: balls.Fly },
  { button: buttons.Line, type: balls.Line },
  { button: buttons.Pop, type: balls.Pop },
  { button: buttons.Bunt, type: balls.GroundBunt },
]
const fixed = [
  { button: buttons.Single, result: results.Single, end: First },
  { button: buttons.Double, result: results.Double, end: Second },
  { button: buttons.Triple, result: results.Triple, end: Third },
  { button: buttons.FieldersChoice, result: results.FieldersChoice, end: First },
  { button: buttons.Error, result: results.ReachedOnError, end: First },
  { button: buttons.HomeRun, result: results.HomeRun, end: H },
  { button: buttons.InsideTheParkHomeRun, result: results.HomeRun, end: H,
    mark: marks.InsideTheParkHomeRun },
  { button: buttons.GroundRuleDouble, result: results.GroundRuleDouble, end: Second },
  { button: buttons.CatchersInterference, result: results.CatchersInterference, end: First },
]

it.each(airAndGround)("adds an in-play pitch after a ball for $button", ({ button, type }) => {
  const state = pitches({}, p.Ball)
  const fielders = [f.Shortstop]
  expectAct(state, act(state, button, ground, Option.none(), fielders),
    pitch(p.InPlay), fielded(state, type, { fielders }))
})

it.each(fixed)("adds an in-play pitch after a ball for $button", ({ button, result, end, mark }) => {
  const state = pitches({}, p.Ball)
  const fielders = [f.Catcher]
  const entry = batting(safe(end))
  expectAct(state, act(state, button, entry, Option.none(), fielders),
    pitch(p.InPlay), expectedBatter(state, result, { fielders, marks: mark === undefined ? [] : [mark] }))
})

it("adds no in-play pitch after a ball for the other five batter buttons", () => {
  const state = pitches({}, p.Ball)
  for (const button of [buttons.Walk, buttons.Strikeout]) {
    expect(Predicate.isTagged(act(state, button, usual(state, button)), kinds.ShortCount)).toBe(true)
  }
  expectAct(state, act(state, buttons.HitByPitch, usual(state, buttons.HitByPitch)),
    expectedBatter(state, results.HitByPitch, {}))
  expectAct(state, act(state, buttons.IntentionalWalkSignaled, usual(state, buttons.IntentionalWalkSignaled)),
    expectedBatter(state, results.IntentionalWalkSignaled, {}))
  const fielders = [f.FirstBase]
  expectAct(state, act(state, buttons.DroppedFoulFly, usual(state, buttons.DroppedFoulFly), Option.none(), fielders),
    expectedBatter(state, results.FoulFlyError, { fielders }))
})

it("adds an in-play pitch after unknown and skips it after X, no pitch, noPitch or strike three", () => {
  const unknown = pitches({}, p.Unknown)
  expectAct(unknown, act(unknown, buttons.Single, single),
    pitch(p.InPlay), expectedBatter(unknown, results.Single, {}))
  for (const state of [pitches({}, p.InPlay), pitches({}), pitches({}, p.NoPitch)]) {
    expectAct(state, act(state, buttons.Single, single), expectedBatter(state, results.Single, {}))
  }
  const struck = pitches({}, p.CalledStrike, p.CalledStrike, p.CalledStrike)
  expect(act(struck, buttons.Single, single)).toEqual({
    _tag: kinds.Refused, refusal: new PlayInconsistentWithPitch({
      event: identity.ref, pending: PendingResult.enums.ThirdStrike, result: results.Single,
    }),
  })
})

const steal = (base: typeof Second | typeof H) =>
  runnerPlay([{ _tag: RunnerPlayKind.enums.StolenBase, base, fielders: [] }],
    RunnerPlayTiming.enums.OnPitch)

it("awards two bases from the added pitch after a steal or the recorded pitch before it", () => {
  const seed = { bases: { [First]: "v6" } }
  const open = played(seed, pitch(p.Ball), steal(Second))
  const inPlay = played(seed, pitch(p.Ball), pitch(p.InPlay), steal(Second))
  const scored = expectAct(open, act(open, buttons.GroundRuleDouble, usual(open, buttons.GroundRuleDouble)),
    pitch(p.InPlay), expectedBatter(open, results.GroundRuleDouble, {}))
  expect(scored.score[Team.enums.VisitingTeam]).toBe(1)
  const held = expectAct(inPlay, act(inPlay, buttons.GroundRuleDouble, usual(inPlay, buttons.GroundRuleDouble)),
    expectedBatter(inPlay, results.GroundRuleDouble, {}))
  expect(held.score[Team.enums.VisitingTeam]).toBe(0)
  expect(held.bases[Third]).toEqual(inPlay.bases[Second])
})

const ended = () => after(pitches({ inning: 9, half: Half.enums.Bottom,
  bases: { [Third]: "d8" } }, p.Ball), at("9@A#0", steal(H)))

it("keeps the corrected version and gives the pitch item 2 and the play item 3", () => {
  const state = pitches({}, p.Ball)
  expectAct(state, act(state, buttons.Single, single),
    pitch(p.InPlay), expectedBatter(state, results.Single, {}))
  const withRunner = pitches({ bases: { [First]: "v6" } }, p.Ball)
  const collision = batting(safe(First), [safe(First)])
  expect(act(withRunner, buttons.Single, collision)).toEqual({
    _tag: kinds.Refused, refusal: new RunnersOnOneBase({
      event: { ...identity.ref, item: 3 }, base: First, origins: [B, First],
    }),
  })
  expect(act(ended(), buttons.Single, single)).toEqual({
    _tag: kinds.Refused, refusal: new EventAfterGameEnded({ event: identity.ref }),
  })
})

it("returns an entry misfit before trying a pitch the step would refuse", () => {
  expect(act(ended(), buttons.Single, batting(safe(First), [safe(Second)])))
    .toEqual({ _tag: kinds.Misfit, reason: ClickMisfit.enums.RunnerPlaces })
})
