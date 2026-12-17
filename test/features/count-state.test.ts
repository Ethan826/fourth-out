import { describe, expect, it } from "@effect/vitest"
import { Option, Record as Rec } from "effect"
import {
  CountEffect,
  PendingResult,
  PitchOutcome,
  countEffectOf,
  type Count,
} from "../../src/domain/pitch.ts"
import { countStateAfter, type CountState } from "../../src/features/count.ts"

const E = CountEffect.enums
const R = PendingResult.enums
const P = PitchOutcome.enums

const known = (balls: number, strikes: number): Count =>
  Option.some({ balls, strikes })

const unknown: Count = Option.none()

/** The seven expected transitions from a known open count (section 8.3). */
const expectedFrom = (
  balls: number, strikes: number,
): Readonly<Record<CountEffect, CountState>> => ({
  [E.AddBall]: {
    count: known(balls + 1, strikes),
    pending: balls === 3 ? R.FourthBall : R.Open,
  },
  [E.AddStrike]: {
    count: known(balls, strikes + 1),
    pending: strikes === 2 ? R.ThirdStrike : R.Open,
  },
  [E.AddStrikeBeforeTwo]: {
    count: known(balls, Math.min(strikes + 1, 2)),
    pending: R.Open,
  },
  [E.NoEffect]: { count: known(balls, strikes), pending: R.Open },
  [E.PutsBallInPlay]: {
    count: known(balls, strikes), pending: R.BallInPlay,
  },
  [E.HitsBatter]: { count: known(balls, strikes), pending: R.PitchHitBatter },
  [E.MakesCountUnknown]: { count: unknown, pending: R.Open },
})

const openUnknown: CountState = { count: unknown, pending: R.Open }

const expectedFromUnknown: Readonly<Record<CountEffect, CountState>> = {
  [E.AddBall]: openUnknown,
  [E.AddStrike]: openUnknown,
  [E.AddStrikeBeforeTwo]: openUnknown,
  [E.NoEffect]: openUnknown,
  [E.PutsBallInPlay]: { count: unknown, pending: R.BallInPlay },
  [E.HitsBatter]: { count: unknown, pending: R.PitchHitBatter },
  [E.MakesCountUnknown]: openUnknown,
}

const expectTransitions = (
  before: Count,
  expected: Readonly<Record<CountEffect, CountState>>,
): void => {
  for (const effect of Rec.values(E)) {
    expect(countStateAfter(before, effect), effect).toEqual(expected[effect])
  }
}

describe("the seven effects at each of the thirteen open counts", () => {
  it.each([
    [0, 0], [0, 1], [0, 2],
    [1, 0], [1, 1], [1, 2],
    [2, 0], [2, 1], [2, 2],
    [3, 0], [3, 1], [3, 2],
  ])("at %i-%i", (balls, strikes) => {
    expectTransitions(known(balls, strikes), expectedFrom(balls, strikes))
  })

  it("at an unknown count", () => {
    expectTransitions(unknown, expectedFromUnknown)
  })
})

it("a no-pitch at 4-3 keeps the count and gives the fourth ball precedence",
  () => {
    const count = known(4, 3)
    expect(countStateAfter(count, countEffectOf[P.NoPitch])).toEqual({
      count, pending: R.FourthBall,
    })
  },
)

it.each([P.Ball, P.CalledStrike])(
  "an unknown pitch erases 2-1 and a later %s keeps it unknown",
  (outcome) => {
    const afterUnknown = countStateAfter(known(2, 1), countEffectOf[P.Unknown])
    expect(afterUnknown).toEqual(openUnknown)
    expect(countStateAfter(afterUnknown.count, countEffectOf[outcome]))
      .toEqual(openUnknown)
  },
)
