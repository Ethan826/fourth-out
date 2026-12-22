/**
 * The count of an open plate appearance and the pending result of its
 * last known pitch (design section 8.3).
 */
import { Option } from "effect"
import type { UmpireCount } from "../domain/divergence.ts"
import {
  CountEffect,
  PendingResult,
  type Count,
  type KnownCount,
} from "../domain/pitch.ts"
import type { PlateAppearanceState } from "../domain/state.ts"

/** The balls of a walk (OBR, Definitions of Terms, "Base on Balls"). */
export const ballsForWalk = 4

/** The strikes of a strikeout (OBR, Definitions of Terms, "Strikeout"). */
export const strikesForStrikeout = 3

/** The strikes below which a foul is a strike (OBR, "Strike"). */
const strikesBeforeFoulsStop = 2

/** The count a plate appearance starts at: known, 0-0 (section 8.3). */
export const startingCount: Count = Option.some({ balls: 0, strikes: 0 })

/** The count and pending result of a plate appearance (design section 8.3). */
export type CountState = Pick<PlateAppearanceState, "count" | "pending">

/**
 * The count and pending result after one pitch (design section 8.3).
 * An unknown count stays unknown. A ball in play or a hit batter sets
 * its own pending result at any count. Otherwise a fourth ball takes
 * precedence over a third strike, even if the count is already 4-3.
 */
export const countStateAfter = (
  count: Count,
  effect: CountEffect,
): CountState => transitions[effect](count)

/**
 * The count and pending result from which a plate appearance goes on
 * after a missed count (OBR rule 8.02(c); T06g ruling 3): the count the
 * umpire held, with nothing pending. The bounded type admits no terminal
 * count, so the plate appearance always goes on open.
 */
export const continuedFrom = (umpireCount: UmpireCount): CountState => ({
  count: Option.some({
    balls: umpireCount.balls, strikes: umpireCount.strikes,
  }),
  pending: PendingResult.enums.Open,
})

/** A known count with one more ball. */
const addBall = (count: KnownCount): KnownCount => ({
  ...count,
  balls: count.balls + 1,
})

/** A known count with one more strike. */
const addStrike = (count: KnownCount): KnownCount => ({
  ...count,
  strikes: count.strikes + 1,
})

/**
 * A known count after a foul: one more strike below two strikes, and
 * none at two or more (OBR, Definitions of Terms, "Strike").
 */
const addFoul = (count: KnownCount): KnownCount =>
  count.strikes < strikesBeforeFoulsStop ? addStrike(count) : count

/** The state for a pitch whose pending result follows from its count. */
const stateOfCount = (count: Count): CountState =>
  ({ count, pending: pendingOfCount(count) })

/** Whether a known count holds a fourth ball. */
const hasFourBalls = (count: KnownCount): boolean =>
  count.balls >= ballsForWalk

/** Whether a known count holds a third strike. */
const hasThreeStrikes = (count: KnownCount): boolean =>
  count.strikes >= strikesForStrikeout

/**
 * The pending result after a pitch that does not end the plate
 * appearance by itself: a fourth ball or a third strike of a known count,
 * and otherwise `open`, as at an unknown count (design section 8.3).
 */
const pendingOfCount = (after: Count): PendingResult =>
  Option.exists(after, hasFourBalls)
    ? PendingResult.enums.FourthBall
    : Option.exists(after, hasThreeStrikes)
      ? PendingResult.enums.ThirdStrike
      : PendingResult.enums.Open

/** The pitch transitions for both fields (design section 8.3). */
const transitions: Readonly<
  Record<CountEffect, (count: Count) => CountState>
> = {
  [CountEffect.enums.AddBall]: (count) =>
    stateOfCount(Option.map(count, addBall)),
  [CountEffect.enums.AddStrike]: (count) =>
    stateOfCount(Option.map(count, addStrike)),
  [CountEffect.enums.AddStrikeBeforeTwo]: (count) =>
    stateOfCount(Option.map(count, addFoul)),
  [CountEffect.enums.NoEffect]: stateOfCount,
  [CountEffect.enums.PutsBallInPlay]: (count) =>
    ({ count, pending: PendingResult.enums.BallInPlay }),
  [CountEffect.enums.HitsBatter]: (count) =>
    ({ count, pending: PendingResult.enums.PitchHitBatter }),
  [CountEffect.enums.MakesCountUnknown]: () => stateOfCount(Option.none()),
}
