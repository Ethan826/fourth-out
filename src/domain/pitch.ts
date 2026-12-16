/**
 * Pitches, pickoff throws and an observed count (design sections 7.2, 7.3
 * and 7.9), and what a pitch does to the count (design section 8.3). The
 * fields are tagged with their event kind in `src/domain/events.ts`,
 * which defines `GameEventKinds`.
 */
import { Record as Rec, Schema, type Option } from "effect"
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

/**
 * What one pitch does to a known count (design sections 8.3 and 9). A
 * foul adds a strike only below two strikes (OBR, Definitions of Terms,
 * "Strike"); a foul bunt adds one always, a third strike included (OBR
 * rule 5.09(a)(4)).
 */
export const CountEffects = {
  AddBall: "addBall",
  AddStrike: "addStrike",
  AddStrikeBeforeTwo: "addStrikeBeforeTwo",
  AddStrikeAlways: "addStrikeAlways",
  NoEffect: "noEffect",
  EndsPlateAppearance: "endsPlateAppearance",
  MakesCountUnknown: "makesCountUnknown",
} as const

/**
 * How the last known pitch of an open plate appearance may have ended it
 * (design sections 8.3 and 9). `open` means no pitch that ends it was
 * observed.
 */
export const PendingResults = {
  Open: "open",
  FourthBall: "fourthBall",
  ThirdStrike: "thirdStrike",
  BallInPlay: "ballInPlay",
  PitchHitBatter: "pitchHitBatter",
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

/** The schema of a count effect, from {@link CountEffects}. */
export const CountEffect = Schema.Literals(Rec.values(CountEffects))

/** One count effect. */
export type CountEffect = typeof CountEffect.Type

/** The schema of a pending result, from {@link PendingResults}. */
export const PendingResult = Schema.Literals(Rec.values(PendingResults))

/** One pending result. */
export type PendingResult = typeof PendingResult.Type

/**
 * The count effect of every pitch outcome: the table of design section
 * 8.3, in one place (design section 9). A strike of unknown type, a
 * missed bunt, a swinging strike on a pitchout and both foul tips add a
 * strike; a no-pitch leaves the count alone.
 */
export const countEffectOf: Readonly<Record<PitchOutcome, CountEffect>> = {
  [PitchOutcomes.Ball]: CountEffects.AddBall,
  [PitchOutcomes.IntentionalBall]: CountEffects.AddBall,
  [PitchOutcomes.Pitchout]: CountEffects.AddBall,
  [PitchOutcomes.AutomaticBall]: CountEffects.AddBall,
  [PitchOutcomes.CalledStrike]: CountEffects.AddStrike,
  [PitchOutcomes.SwingingStrike]: CountEffects.AddStrike,
  [PitchOutcomes.AutomaticStrike]: CountEffects.AddStrike,
  [PitchOutcomes.StrikeOfUnknownType]: CountEffects.AddStrike,
  [PitchOutcomes.MissedBunt]: CountEffects.AddStrike,
  [PitchOutcomes.SwingingOnPitchout]: CountEffects.AddStrike,
  [PitchOutcomes.FoulTip]: CountEffects.AddStrike,
  [PitchOutcomes.FoulTipOnBunt]: CountEffects.AddStrike,
  [PitchOutcomes.Foul]: CountEffects.AddStrikeBeforeTwo,
  [PitchOutcomes.FoulOnPitchout]: CountEffects.AddStrikeBeforeTwo,
  [PitchOutcomes.FoulBunt]: CountEffects.AddStrikeAlways,
  [PitchOutcomes.InPlay]: CountEffects.EndsPlateAppearance,
  [PitchOutcomes.InPlayOnPitchout]: CountEffects.EndsPlateAppearance,
  [PitchOutcomes.HitBatter]: CountEffects.EndsPlateAppearance,
  [PitchOutcomes.NoPitch]: CountEffects.NoEffect,
  [PitchOutcomes.Unknown]: CountEffects.MakesCountUnknown,
}

/**
 * A count the step knows (design section 8.3): balls 0 to 4 and strikes
 * 0 to 3, since a fourth ball or a third strike stays in the count until
 * the batter play closes the plate appearance.
 */
export interface KnownCount {
  readonly balls: number
  readonly strikes: number
}

/**
 * The count of an open plate appearance (design section 8.3): a known
 * count, or none when it is `unknown`.
 */
export type Count = Option.Option<KnownCount>
