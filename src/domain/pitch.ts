/**
 * Pitches, pickoff throws and an observed count (design sections 7.2, 7.3
 * and 7.9), and what a pitch does to the count (design section 8.3). The
 * fields are tagged with their event kind in `src/domain/events.ts`,
 * which defines `GameEventKind`.
 */
import { Schema, type Option } from "effect"
import { Base } from "./bases.ts"

/**
 * The outcomes of one pitch (design section 9). Each Retrosheet pitch
 * letter maps to one of these in the Retrosheet decoder; Domain has only
 * the names (design section 7.2).
 */
export const PitchOutcome = Schema.Enum({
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
})

/**
 * What one pitch does to the count and pending result (sections 8.3 and 9). A
 * foul adds a strike only below two strikes (OBR, Definitions of Terms,
 * "Strike"); a foul bunt adds one always, a third strike included (OBR
 * rule 5.09(a)(4)).
 */
export const CountEffect = Schema.Enum({
  AddBall: "addBall",
  AddStrike: "addStrike",
  AddStrikeBeforeTwo: "addStrikeBeforeTwo",
  NoEffect: "noEffect",
  PutsBallInPlay: "putsBallInPlay",
  HitsBatter: "hitsBatter",
  MakesCountUnknown: "makesCountUnknown",
})

/**
 * How the last known pitch of an open plate appearance may have ended it
 * (design sections 8.3 and 9). `open` means no pitch that ends it was
 * observed.
 */
export const PendingResult = Schema.Enum({
  Open: "open",
  FourthBall: "fourthBall",
  ThirdStrike: "thirdStrike",
  BallInPlay: "ballInPlay",
  PitchHitBatter: "pitchHitBatter",
})

/** The most balls an observed count can show: three (section 7.9). */
const mostBalls = 3

/** The most strikes an observed count can show: two (section 7.9). */
const mostStrikes = 2

/** One pitch outcome. */
export type PitchOutcome = typeof PitchOutcome.Type

/** The fields of a pitch event (design section 7.2). */
export const pitchFields = {
  /** What happened on the pitch, including whether no pitch was thrown. */
  outcome: PitchOutcome,
  /**
   * Whether the catcher blocked the pitch, Retrosheet marker `*` (design
   * section 7.3).
   */
  catcherBlocked: Schema.Boolean,
  /**
   * Whether a runner was going on the pitch, Retrosheet marker `>` (design
   * section 7.3).
   */
  runnerGoing: Schema.Boolean,
}

/** The fields of a pickoff throw event (design section 7.3). */
export const pickoffThrowFields = {
  /** The base the throw went to, Retrosheet marker `1` through `3`. */
  base: Base,
  /** Whether the catcher threw it, Retrosheet marker `+`. */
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

/** The fields of an observed count event (design section 7.9). */
export const observedCountFields = {
  /** The balls seen by the scorer, a whole number from 0 to 3. */
  balls: Balls,
  /** The strikes seen by the scorer, a whole number from 0 to 2. */
  strikes: Strikes,
}

/** One pitch's effect on count and pending result (design section 8.3). */
export type CountEffect = typeof CountEffect.Type

/** One pending result. */
export type PendingResult = typeof PendingResult.Type

/**
 * The count effect of every pitch outcome: the table of design section
 * 8.3, in one place (design section 9). A strike of unknown type, a
 * missed bunt, a swinging strike on a pitchout and both foul tips add a
 * strike; a no-pitch leaves the count alone.
 */
export const countEffectOf: Readonly<Record<PitchOutcome, CountEffect>> = {
  [PitchOutcome.enums.Ball]: CountEffect.enums.AddBall,
  [PitchOutcome.enums.IntentionalBall]: CountEffect.enums.AddBall,
  [PitchOutcome.enums.Pitchout]: CountEffect.enums.AddBall,
  [PitchOutcome.enums.AutomaticBall]: CountEffect.enums.AddBall,
  [PitchOutcome.enums.CalledStrike]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.SwingingStrike]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.AutomaticStrike]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.StrikeOfUnknownType]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.MissedBunt]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.SwingingOnPitchout]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.FoulTip]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.FoulTipOnBunt]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.Foul]: CountEffect.enums.AddStrikeBeforeTwo,
  [PitchOutcome.enums.FoulOnPitchout]: CountEffect.enums.AddStrikeBeforeTwo,
  [PitchOutcome.enums.FoulBunt]: CountEffect.enums.AddStrike,
  [PitchOutcome.enums.InPlay]: CountEffect.enums.PutsBallInPlay,
  [PitchOutcome.enums.InPlayOnPitchout]: CountEffect.enums.PutsBallInPlay,
  [PitchOutcome.enums.HitBatter]: CountEffect.enums.HitsBatter,
  [PitchOutcome.enums.NoPitch]: CountEffect.enums.NoEffect,
  [PitchOutcome.enums.Unknown]: CountEffect.enums.MakesCountUnknown,
}

/** A count the step knows (design section 8.3). */
export interface KnownCount {
  /**
   * The balls counted, from 0 to 4. A fourth ball stays until the batter play
   * closes the appearance.
   */
  readonly balls: number
  /**
   * The strikes counted, from 0 to 3. A third strike stays until the batter
   * play closes the appearance.
   */
  readonly strikes: number
}

/**
 * The count of an open plate appearance (design section 8.3): a known
 * count, or none when it is `unknown`.
 */
export type Count = Option.Option<KnownCount>
