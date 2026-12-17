/**
 * The count of an open plate appearance and the pending result of its
 * last known pitch (design section 8.3). Each pitch outcome's effect is
 * read from `countEffectOf`, the one home of section 8.3's table.
 */
import { Match, Option } from "effect"
import {
  CountEffect,
  PendingResult,
  PitchOutcome,
  countEffectOf,
  type Count,
  type KnownCount,
} from "../domain/pitch.ts"

/** The balls of a walk (OBR, Definitions of Terms, "Base on Balls"). */
export const ballsForWalk = 4

/** The strikes of a strikeout (OBR, Definitions of Terms, "Strikeout"). */
export const strikesForStrikeout = 3

/** The strikes below which a foul is a strike (OBR, "Strike"). */
const strikesBeforeFoulsStop = 2

/** The count a plate appearance starts at: known, 0-0 (section 8.3). */
export const startingCount: Count = Option.some({ balls: 0, strikes: 0 })

/**
 * The count after one pitch (design section 8.3; claim C1). A known
 * count changes by the outcome's effect; an unknown pitch makes it
 * unknown, and an unknown count stays unknown until an observed count.
 */
export const countAfter = (count: Count, outcome: PitchOutcome): Count =>
  Option.flatMap(count, applyEffect(countEffectOf[outcome]))

/**
 * The pending result after one pitch, given the count before it (design
 * section 8.3): a hit batter is `pitchHitBatter` and a ball in play
 * `ballInPlay`, at any count; otherwise the count after the pitch decides.
 */
export const pendingAfter = (
  count: Count,
  outcome: PitchOutcome,
): PendingResult =>
  outcome === PitchOutcome.enums.HitBatter
    ? PendingResult.enums.PitchHitBatter
    : countEffectOf[outcome] === CountEffect.enums.EndsPlateAppearance
      ? PendingResult.enums.BallInPlay
      : pendingOfCount(countAfter(count, outcome))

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

/** What an effect does to a known count; none makes it unknown. */
const applyEffect =
  (effect: CountEffect) =>
  (count: KnownCount): Count =>
    Match.value(effect).pipe(
      Match.when(CountEffect.enums.AddBall, () => Option.some(addBall(count))),
      Match.when(CountEffect.enums.AddStrike, () =>
        Option.some(addStrike(count)),
      ),
      Match.when(CountEffect.enums.AddStrikeAlways, () =>
        Option.some(addStrike(count)),
      ),
      Match.when(CountEffect.enums.AddStrikeBeforeTwo, () =>
        Option.some(addFoul(count)),
      ),
      Match.when(CountEffect.enums.MakesCountUnknown, () => Option.none()),
      Match.orElse(() => Option.some(count)),
    )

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
