/**
 * The open plate appearance through its events (design sections 8.3 and
 * 8.4; coordinator ruling R1, items 3 and 7), and the checks a batter
 * play meets against it: the asserted batter, the pending result and the
 * count.
 */
import { Array as Arr, Option } from "effect"
import type { EventRef } from "../domain/effective.ts"
import {
  PendingResult,
  PitchOutcome,
  countEffectOf,
  type KnownCount,
} from "../domain/pitch.ts"
import {
  BatterResult,
  RunnerPlayTiming,
} from "../domain/plays.ts"
import type { PlateAppearanceState } from "../domain/state.ts"
import type { BatterPlay } from "../domain/events.ts"
import {
  ballsForWalk,
  countStateAfter,
  strikesForStrikeout,
} from "./count.ts"
import {
  AssertedBatterMismatch,
  NoPitchForRunnerPlay,
  PitchAfterPlateAppearanceEnded,
  PlayInconsistentWithPitch,
  StrikeoutWithoutThreeStrikes,
  WalkWithoutFourBalls,
  type Inconsistency,
} from "./inconsistencies.ts"

/** A batter play. */
type BatterPlayEvent = typeof BatterPlay.Type

/** The results that every pending result but `open` admits (8.3). */
const admitted: Readonly<Record<PendingResult, ReadonlyArray<BatterResult>>> = {
  [PendingResult.enums.Open]: Arr.empty(),
  [PendingResult.enums.FourthBall]: [
    BatterResult.enums.Walk,
    BatterResult.enums.IntentionalWalk,
  ],
  [PendingResult.enums.ThirdStrike]: [BatterResult.enums.Strikeout],
  [PendingResult.enums.BallInPlay]: [
    BatterResult.enums.FieldedOut,
    BatterResult.enums.Single,
    BatterResult.enums.Double,
    BatterResult.enums.Triple,
    BatterResult.enums.HomeRun,
    BatterResult.enums.GroundRuleDouble,
    BatterResult.enums.ReachedOnError,
    BatterResult.enums.FieldersChoice,
    BatterResult.enums.CatchersInterference,
  ],
  [PendingResult.enums.PitchHitBatter]: [BatterResult.enums.HitByPitch],
}

/** The plate appearance with its first event set, if none was yet. */
export const noted = (
  plate: PlateAppearanceState,
  ref: EventRef,
): PlateAppearanceState => ({
  ...plate,
  firstEvent: Option.orElse(plate.firstEvent, () => Option.some(ref)),
})

/**
 * The plate appearance after a pitch (design section 8.3): its count and
 * pending result. A pitch other than a no-pitch is a recorded pitch, which
 * turns the count checks on (coordinator ruling R3, item F1), and is a
 * pitch for an `onPitch` runner play (coordinator ruling R1, item 3).
 * `atPitch` is what the pitch's moment fixes: whether a strikeout would
 * be on it and the batter could run (owner ruling R3, point B), and the
 * runner on each base, for a ground-rule double (coordinator ruling R6,
 * F1). A no-pitch is no pitch thrown, so it keeps the last pitch's
 * moment (coordinator ruling R8, F2).
 */
export const afterPitch = (
  plate: PlateAppearanceState,
  ref: EventRef,
  outcome: PitchOutcome,
  atPitch: PitchMoment,
): PlateAppearanceState => {
  const pitched = outcome !== PitchOutcome.enums.NoPitch
  return {
    ...noted(plate, ref),
    ...countStateAfter(plate.count, countEffectOf[outcome]),
    pitchRecorded: plate.pitchRecorded || pitched,
    afterPitch: pitched,
    ...(pitched ? atPitch : momentOf(plate)),
  }
}

/**
 * What the plate appearance keeps of the moment a pitch was thrown: the
 * fields of {@link PlateAppearanceState} read later by the strikeout and
 * the ground-rule double.
 */
export type PitchMoment = Pick<
  PlateAppearanceState,
  "mayRunOnThirdStrike" | "runnersAtPitch"
>

/**
 * The plate appearance after an observed count (design section 8.3): the
 * count is known again. It records no pitch, so it does not turn the
 * count checks on (coordinator ruling R3, item F1). A strikeout after it
 * is on no pitch recorded before it (coordinator ruling R8, F2).
 */
export const afterObservedCount = (
  plate: PlateAppearanceState,
  ref: EventRef,
  count: KnownCount,
): PlateAppearanceState => ({
  ...noted(plate, ref),
  count: Option.some({ balls: count.balls, strikes: count.strikes }),
  pending: PendingResult.enums.Open,
  mayRunOnThirdStrike: Option.none(),
})

/**
 * The plate appearance after a pickoff throw or a runner play: no pitch
 * is just before the next event (coordinator ruling R1, item 3).
 */
export const afterThrowOrRunnerPlay = (
  plate: PlateAppearanceState,
  ref: EventRef,
): PlateAppearanceState => ({ ...noted(plate, ref), afterPitch: false })

/**
 * `PitchAfterPlateAppearanceEnded` for a pitch or an observed count once
 * the last known pitch ended the plate appearance (design section 8.3).
 */
export const pitchAfterEnd = (
  plate: PlateAppearanceState,
  ref: EventRef,
): Option.Option<Inconsistency> =>
  plate.pending === PendingResult.enums.Open
    ? Option.none()
    : Option.some(
        new PitchAfterPlateAppearanceEnded({
          event: ref,
          pending: plate.pending,
        }),
      )

/**
 * `NoPitchForRunnerPlay` for an `onPitch` runner play when the last event
 * of the plate appearance that records something on the field was not a
 * pitch (design section 7.3; coordinator ruling R1, item 3).
 */
export const noPitchBefore = (
  plate: PlateAppearanceState,
  ref: EventRef,
  timing: RunnerPlayTiming,
): Option.Option<Inconsistency> =>
  timing === RunnerPlayTiming.enums.OnPitch && !plate.afterPitch
    ? Option.some(new NoPitchForRunnerPlay({ event: ref }))
    : Option.none()

/** `AssertedBatterMismatch` when the play names another batter (8.4). */
export const assertedBatterMismatch = (
  plate: PlateAppearanceState,
  ref: EventRef,
  play: BatterPlayEvent,
): Option.Option<Inconsistency> =>
  play.assertedBatter === plate.batter
    ? Option.none()
    : Option.some(
        new AssertedBatterMismatch({
          event: ref,
          stated: play.assertedBatter,
          expected: plate.batter,
        }),
      )

/**
 * `PlayInconsistentWithPitch` when the pending result does not admit the
 * play's result (design section 8.3); `open` admits any.
 */
export const inconsistentWithPitch = (
  plate: PlateAppearanceState,
  ref: EventRef,
  play: BatterPlayEvent,
): Option.Option<Inconsistency> =>
  plate.pending === PendingResult.enums.Open ||
  Arr.contains(admitted[plate.pending], play.result)
    ? Option.none()
    : Option.some(
        new PlayInconsistentWithPitch({
          event: ref,
          pending: plate.pending,
          result: play.result,
        }),
      )

/**
 * The count check of design section 8.3: once a pitch is recorded, on a
 * known count, whether pitches or an observed count set it, a walk or a
 * pitched intentional walk needs four balls and a strikeout three
 * strikes (coordinator ruling R3, item F1). A signaled intentional walk
 * needs neither (claim C5).
 */
export const countShort = (
  plate: PlateAppearanceState,
  ref: EventRef,
  play: BatterPlayEvent,
): Option.Option<Inconsistency> =>
  Option.flatMap(
    Option.filter(plate.count, () => plate.pitchRecorded),
    shortOf(ref, play.result),
  )

/**
 * The refusal of a result on a known count it falls short of: a walk
 * without four balls, or a strikeout without three strikes.
 */
const shortOf =
  (ref: EventRef, result: BatterResult) =>
  (count: KnownCount): Option.Option<Inconsistency> =>
    needsFourBalls(result) && count.balls < ballsForWalk
      ? Option.some(new WalkWithoutFourBalls({ event: ref, count }))
      : result === BatterResult.enums.Strikeout &&
          count.strikes < strikesForStrikeout
        ? Option.some(new StrikeoutWithoutThreeStrikes({ event: ref, count }))
        : Option.none()

/** What a plate appearance keeps of the moment of its last pitch. */
const momentOf = ({
  mayRunOnThirdStrike,
  runnersAtPitch,
}: PlateAppearanceState): PitchMoment => ({
  mayRunOnThirdStrike,
  runnersAtPitch,
})

/** Whether a result is a walk that needs four balls (8.3). */
const needsFourBalls = (result: BatterResult): boolean =>
  result === BatterResult.enums.Walk ||
  result === BatterResult.enums.IntentionalWalk
