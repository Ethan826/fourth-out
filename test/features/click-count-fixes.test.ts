import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { ShortCountFix } from "../../src/domain/click-play.ts"
import { RuleDivergence } from "../../src/domain/divergence.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import {
  BatterMayNotRun, PlayInconsistentWithPitch, StrikeoutWithoutThreeStrikes, WalkWithoutFourBalls,
} from "../../src/features/step.ts"
import { pitch } from "../support/encoded.ts"
import { played } from "../support/step.ts"
import { act, expectAct, p, pitches, usual } from "./click-act-fixtures.ts"
import { First, Second, batting, buttons, expectedBatter, identity, kinds, manual, results, safe } from "./click-fixtures.ts"
import { choices, refusalAt } from "./click-menu-fixtures.ts"

const fix = ShortCountFix.enums
const divergence = RuleDivergence.enums

it.each([
  { button: buttons.Walk, result: results.Walk, Refusal: WalkWithoutFourBalls,
    mark: divergence.MissedCountWalk },
  { button: buttons.Strikeout, result: results.Strikeout, Refusal: StrikeoutWithoutThreeStrikes,
    mark: divergence.MissedCountStrikeout },
])("offers missed pitch then umpire miscount on a recorded short $button", ({ button, result, Refusal, mark }) => {
  const state = pitches({}, p.Ball, p.Ball, p.CalledStrike)
  const { count } = state.plateAppearance
  assert(Option.isSome(count))
  const entry = usual(state, button)
  const offer = {
    _tag: kinds.ShortCount,
    refusal: new Refusal({ event: identity.ref, count: count.value }),
    fixes: [fix.MissedPitch, fix.UmpireLostCount],
  }
  expect(act(state, button, entry)).toEqual(offer)
  expect(choices([], state, button)).toEqual([{ entry, act: offer }])
  expect(refusalAt([], state, button)).toEqual(Option.none())
  expectAct(state, act(state, button, entry, Option.some(fix.MissedPitch)),
    pitch(p.Unknown), expectedBatter(state, result, {}))
  expectAct(state, act(state, button, entry, Option.some(fix.UmpireLostCount)),
    expectedBatter(state, result, { divergence: mark }))
})

it.each([
  { button: buttons.Walk, result: results.Walk },
  { button: buttons.Strikeout, result: results.Strikeout },
])("offers no fix for $button with unrecorded or unknown pitches", ({ button, result }) => {
  const observed = played({}, { _tag: GameEventKind.enums.ObservedCount, balls: 2, strikes: 1 })
  for (const state of [observed, pitches({}), pitches({}, p.Unknown)]) {
    const entry = usual(state, button)
    const original = act(state, button, entry)
    expectAct(state, original, expectedBatter(state, result, {}))
    for (const selected of [fix.MissedPitch, fix.UmpireLostCount]) {
      expect(act(state, button, entry, Option.some(selected))).toEqual(original)
    }
  }
})

it("both short-strikeout fixes still refuse a batter who may not run", () => {
  const state = pitches({ bases: { [First]: "v6" }, outs: 1 },
    p.Ball, p.CalledStrike, p.CalledStrike)
  const entry = manual(batting(safe(First), [safe(Second)]))
  expect(Predicate.isTagged(act(state, buttons.Strikeout, entry), kinds.ShortCount)).toBe(true)
  expect(act(state, buttons.Strikeout, entry, Option.some(fix.MissedPitch))).toEqual({
    _tag: kinds.Refused, refusal: new BatterMayNotRun({ event: { ...identity.ref, item: 3 } }),
  })
  expect(act(state, buttons.Strikeout, entry, Option.some(fix.UmpireLostCount))).toEqual({
    _tag: kinds.Refused, refusal: new BatterMayNotRun({ event: identity.ref }),
  })
})

it("refuses a walk with a third strike pending without offering a fix", () => {
  const state = pitches({}, p.CalledStrike, p.CalledStrike, p.CalledStrike)
  const entry = usual(state, buttons.Walk)
  const expected = { _tag: kinds.Refused, refusal: new PlayInconsistentWithPitch({
    event: identity.ref, pending: PendingResult.enums.ThirdStrike, result: results.Walk,
  }) }
  expect(act(state, buttons.Walk, entry)).toEqual(expected)
  expect(act(state, buttons.Walk, entry, Option.some(fix.MissedPitch))).toEqual(expected)
  expect(choices([], state, buttons.Walk)).toEqual([])
})
