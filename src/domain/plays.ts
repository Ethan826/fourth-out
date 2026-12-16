/**
 * The vocabularies of plays (design sections 7.4, 7.5 and 9). The play
 * records built from them are in `runner-parts.ts`, `outcomes.ts` and
 * `play-records.ts`, so that this module, which the lint names as the
 * one that may spell these values, stays within its length.
 */
import { Record as Rec, Schema } from "effect"

/**
 * The kinds of a play that does not involve the batter (design section
 * 7.4; Retrosheet `BK`, `CS`, `DI`, `OA`, `PB`, `WP`, `PO`, `POCS`, `SB`).
 */
export const RunnerPlayKinds = {
  Balk: "balk",
  CaughtStealing: "caughtStealing",
  DefensiveIndifference: "defensiveIndifference",
  OtherAdvance: "otherAdvance",
  PassedBall: "passedBall",
  WildPitch: "wildPitch",
  Pickoff: "pickoff",
  PickoffCaughtStealing: "pickoffCaughtStealing",
  StolenBase: "stolenBase",
} as const

/**
 * Whether a runner play came on the pitch before it or between pitches
 * (design section 7.3).
 */
export const RunnerPlayTimings = {
  OnPitch: "onPitch",
  BetweenPitches: "betweenPitches",
} as const

/**
 * The batter's results (design section 7.5). `reachedOnError` is the
 * design's `error`, renamed because `"error"` is also the value of
 * Effect's parse option `onExcessProperty`, which `strict.ts` must spell
 * (one string, one meaning, design section 9).
 */
export const BatterResults = {
  FieldedOut: "fieldedOut",
  Strikeout: "strikeout",
  Single: "single",
  Double: "double",
  Triple: "triple",
  HomeRun: "homeRun",
  GroundRuleDouble: "groundRuleDouble",
  Walk: "walk",
  IntentionalWalk: "intentionalWalk",
  IntentionalWalkSignaled: "intentionalWalkSignaled",
  HitByPitch: "hitByPitch",
  ReachedOnError: "reachedOnError",
  FieldersChoice: "fieldersChoice",
  CatchersInterference: "catchersInterference",
  FoulFlyError: "foulFlyError",
} as const

/** The types of a batted ball (design section 7.5; coordinator ruling F2). */
export const BattedBallTypes = {
  Ground: "ground",
  Line: "line",
  Pop: "pop",
  Fly: "fly",
  GroundBunt: "groundBunt",
  PopBunt: "popBunt",
  LineBunt: "lineBunt",
} as const

/** The marks of a play (design section 7.5; Retrosheet modifiers). */
export const PlayMarks = {
  ForceOut: "forceOut",
  DoublePlay: "doublePlay",
  GroundedIntoDoublePlay: "groundedIntoDoublePlay",
  LinedIntoDoublePlay: "linedIntoDoublePlay",
  TriplePlay: "triplePlay",
  SacrificeFly: "sacrificeFly",
  SacrificeHit: "sacrificeHit",
  Interference: "interference",
  Obstruction: "obstruction",
  InsideTheParkHomeRun: "insideTheParkHomeRun",
  Throw: "throw",
} as const

/**
 * The kinds of a play's third out (design sections 7.6 and 9; OBR rule
 * 5.08(a)): a force out, the batter-runner put out before he touched
 * first, or any other out, a time play, before which a crossing counts.
 */
export const ThirdOutKinds = {
  Force: "force",
  BatterBeforeFirst: "batterBeforeFirst",
  TimePlay: "timePlay",
} as const

/** A run's earned-run mark, Retrosheet `(UR)` and `(TUR)` (section 7.5). */
export const RunMarks = {
  Unearned: "unearned",
  TeamUnearned: "teamUnearned",
} as const

/** A run's RBI mark, Retrosheet `(RBI)` and `(NR)` (section 7.5). */
export const RbiMarks = { Credited: "credited", Denied: "denied" } as const

/** The schema of a runner play's kind, from {@link RunnerPlayKinds}. */
export const RunnerPlayKind = Schema.Literals(Rec.values(RunnerPlayKinds))

/** The schema of a timing, from {@link RunnerPlayTimings}. */
export const RunnerPlayTiming = Schema.Literals(Rec.values(RunnerPlayTimings))

/** `onPitch` or `betweenPitches`. */
export type RunnerPlayTiming = typeof RunnerPlayTiming.Type

/** The schema of a batter's result, from {@link BatterResults}. */
export const BatterResult = Schema.Literals(Rec.values(BatterResults))

/** One batter's result. */
export type BatterResult = typeof BatterResult.Type

/** The schema of a batted ball's type, from {@link BattedBallTypes}. */
export const BattedBallType = Schema.Literals(Rec.values(BattedBallTypes))

/** One type of batted ball. */
export type BattedBallType = typeof BattedBallType.Type

/** The schema of a play mark, from {@link PlayMarks}. */
export const PlayMark = Schema.Literals(Rec.values(PlayMarks))

/** One play mark. */
export type PlayMark = typeof PlayMark.Type

/** The schema of a third out's kind, from {@link ThirdOutKinds}. */
export const ThirdOutKind = Schema.Literals(Rec.values(ThirdOutKinds))

/** One kind of third out. */
export type ThirdOutKind = typeof ThirdOutKind.Type

/** The schema of a run mark, from {@link RunMarks}. */
export const RunMark = Schema.Literals(Rec.values(RunMarks))

/** The schema of an RBI mark, from {@link RbiMarks}. */
export const RbiMark = Schema.Literals(Rec.values(RbiMarks))
