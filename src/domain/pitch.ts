/**
 * Pitches, pickoff throws and an observed count (design sections 7.2, 7.3
 * and 7.9). The fields are tagged with their event kind in
 * `src/domain/events.ts`, which defines `GameEventKinds`.
 */
import { Record as Rec, Schema } from "effect"
import { Base } from "./bases.ts"

/**
 * The outcomes of one pitch (design section 9). Each Retrosheet pitch
 * letter maps to one of these in the Retrosheet decoder; Domain has only
 * the names (design section 7.2).
 */
export const PitchOutcomes = {
  Ball: "ball",
  CalledStrike: "calledStrike",
  SwingingStrike: "swingingStrike",
  Foul: "foul",
  FoulTip: "foulTip",
  FoulBunt: "foulBunt",
  MissedBunt: "missedBunt",
  FoulTipOnBunt: "foulTipOnBunt",
  InPlay: "inPlay",
  HitBatter: "hitBatter",
  IntentionalBall: "intentionalBall",
  Pitchout: "pitchout",
  SwingingOnPitchout: "swingingOnPitchout",
  FoulOnPitchout: "foulOnPitchout",
  InPlayOnPitchout: "inPlayOnPitchout",
  AutomaticStrike: "automaticStrike",
  AutomaticBall: "automaticBall",
  StrikeOfUnknownType: "strikeOfUnknownType",
  Unknown: "unknown",
  NoPitch: "noPitch",
} as const

/** The most balls an observed count can show: three (section 7.9). */
const mostBalls = 3

/** The most strikes an observed count can show: two (section 7.9). */
const mostStrikes = 2

/** The schema of a pitch outcome, from {@link PitchOutcomes}. */
export const PitchOutcome = Schema.Literals(Rec.values(PitchOutcomes))

/** One pitch outcome. */
export type PitchOutcome = typeof PitchOutcome.Type

/**
 * The fields of a `pitch` event (design section 7.2): its outcome, and
 * the markers `*` (the catcher blocked it) and `>` (a runner was going)
 * of section 7.3, each stated as true or false.
 */
export const pitchFields = {
  outcome: PitchOutcome,
  catcherBlocked: Schema.Boolean,
  runnerGoing: Schema.Boolean,
}

/**
 * The fields of a `pickoffThrow` event (design section 7.3): the base it
 * went to, markers `1` to `3`, and whether the catcher threw it, marker
 * `+`.
 */
export const pickoffThrowFields = {
  base: Base,
  byCatcher: Schema.Boolean,
}

/**
 * The balls of an observed count: a whole number from 0 to 3 (section
 * 7.9; coordinator ruling 3). The brand holds the bound in the type: only
 * a decoder or `Balls.makeOption` makes one (review mxq6fkan-how1ag, F2).
 */
export const Balls = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: mostBalls }),
).pipe(Schema.brand("Balls"))

/**
 * The strikes of an observed count: a whole number from 0 to 2 (section
 * 7.9; coordinator ruling 3), branded as {@link Balls} is.
 */
export const Strikes = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: mostStrikes }),
).pipe(Schema.brand("Strikes"))

/**
 * The fields of an `observedCount` event (design section 7.9): a count the
 * scorer saw, 0 to 3 balls and 0 to 2 strikes.
 */
export const observedCountFields = {
  balls: Balls,
  strikes: Strikes,
}
