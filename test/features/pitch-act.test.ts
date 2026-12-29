import { assert, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { pitchActFor, resultOf } from "../../src/features/pitch-act.ts"
import { step } from "../../src/features/step.ts"
import { batterPlay, pitch } from "../support/encoded.ts"
import { after, typed, view } from "../support/step.ts"
import { p, pitches } from "./click-act-fixtures.ts"
import { identity, results } from "./click-fixtures.ts"
import {
  ballFour, continued, effectivePitch, pitchKinds, ready, strikeThree,
  threeBalls, twoStrikes, typedAct, umpire,
} from "./pitch-act-fixtures.ts"

it("uses one event for the first ball and consecutive corrected references on ball four", () => {
  const ball = effectivePitch(pitch(p.Ball))
  expect(typedAct(pitches({}), p.Ball)).toEqual({ _tag: pitchKinds.Ready, events: [ball] })
  const state = pitches({}, ...threeBalls)
  expect(typedAct(state, p.Ball)).toEqual({
    _tag: pitchKinds.Ready, events: [ball, {
      ...identity,
      ref: { ...identity.ref, item: 3 },
      event: typed(batterPlay(results.Walk, state.plateAppearance.batter)),
    }],
  })
})

it("preserves catcherBlocked and runnerGoing even when adding the continuation mark", () => {
  const flags = { catcherBlocked: true, runnerGoing: true }
  const input = pitch(p.Ball, flags)
  const count = umpire(2, 1)
  expect(ready(pitchActFor(pitches({}), input, Option.none(), identity)))
    .toEqual([effectivePitch(input)])
  expect(ready(pitchActFor(strikeThree(), input, Option.some(count), identity)))
    .toEqual([effectivePitch({ ...continued(p.Ball, count), ...flags })])
})

it.each([p.InPlay, p.HitBatter])("preserves the step's full refusal after %s", (outcome) => {
  const state = pitches({}, outcome)
  const refused = step(state, effectivePitch(pitch(p.Ball)))
  assert(Result.isFailure(refused))
  for (const count of [Option.none(), Option.some(umpire(3, 1))]) {
    expect(typedAct(state, p.Ball, count)).toEqual({
      _tag: pitchKinds.Refused, refusal: refused.failure,
    })
  }
})

it.each([
  { prefix: [...threeBalls, p.Ball], balls: 3, strikes: 0 },
  { prefix: [p.CalledStrike, ...threeBalls, p.Ball], balls: 3, strikes: 1 },
  { prefix: [...twoStrikes, ...threeBalls, p.Ball], balls: 3, strikes: 2 },
  { prefix: [...twoStrikes, p.CalledStrike], balls: 0, strikes: 2 },
  { prefix: [...threeBalls, ...twoStrikes, p.CalledStrike], balls: 3, strikes: 2 },
])("offers $balls-$strikes by backing out only the terminal pitch", ({ prefix, balls, strikes }) => {
  expect(typedAct(pitches({}, ...prefix), p.Ball)).toEqual({
    _tag: pitchKinds.UmpireCount, offered: umpire(balls, strikes),
  })
})

it.each([
  { outcome: p.Ball, count: "0-0", result: results.Walk, umpireCount: umpire(3, 1) },
  { outcome: p.CalledStrike, count: "3-2", result: undefined, umpireCount: umpire(3, 1) },
  { outcome: p.Foul, count: "3-2", result: undefined, umpireCount: umpire(3, 1) },
  { outcome: p.HitBatter, count: "0-0", result: results.HitByPitch, umpireCount: umpire(3, 1) },
  { outcome: p.NoPitch, count: "3-1", result: undefined, umpireCount: umpire(3, 1) },
  { outcome: p.Unknown, count: "?", result: undefined, umpireCount: umpire(3, 1) },
  { outcome: p.CalledStrike, count: "0-0", result: results.Strikeout, umpireCount: umpire(1, 2) },
])("applies $outcome from the umpire's $umpireCount and leaves $count", ({ outcome, count, result, umpireCount }) => {
  const state = ballFour()
  const events = ready(typedAct(state, outcome, Option.some(umpireCount)))
  const marked = effectivePitch(continued(outcome, umpireCount))
  const expected = Option.map(Option.fromUndefinedOr(result),
    (each) => typed(batterPlay(each, state.plateAppearance.batter)))
  expect(events[0]).toEqual(marked)
  expect(Option.fromUndefinedOr(events[1]?.event)).toEqual(expected)
  expect(resultOf(state, marked)).toEqual(expected)
  const final = after(state, ...events)
  expect(view(final).count).toBe(count)
  if (result === results.HitByPitch) expect(view(final).bases).toBe(`${state.plateAppearance.batter} - -`)
})

it("honors a different supplied count and ignores a supplied count on an open appearance", () => {
  const terminal = strikeThree()
  const supplied = umpire(2, 0)
  const events = ready(typedAct(terminal, p.Ball, Option.some(supplied)))
  expect(events).toEqual([effectivePitch(continued(p.Ball, supplied))])
  expect(view(after(terminal, ...events)).count).toBe("3-0")
  const ordinary = pitches({}, p.Ball, p.Ball, p.CalledStrike)
  expect(typedAct(ordinary, p.Ball, Option.some(supplied))).toEqual(typedAct(ordinary, p.Ball))
})
