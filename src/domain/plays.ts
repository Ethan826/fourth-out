/**
 * The vocabularies of plays (design sections 7.4, 7.5 and 9). The play
 * records built from them are in `runner-parts.ts`, `outcomes.ts` and
 * `play-records.ts`, so that this module, which the lint names as the
 * one that may spell these values, stays within its length.
 */
import { Schema } from "effect"

/**
 * The kinds of a play that does not involve the batter (design section
 * 7.4; Retrosheet `BK`, `CS`, `DI`, `OA`, `PB`, `WP`, `PO`, `POCS`, `SB`).
 */
export const RunnerPlayKind = Schema.Enum({
  Balk: "balk",
  CaughtStealing: "caughtStealing",
  DefensiveIndifference: "defensiveIndifference",
  OtherAdvance: "otherAdvance",
  PassedBall: "passedBall",
  WildPitch: "wildPitch",
  Pickoff: "pickoff",
  PickoffCaughtStealing: "pickoffCaughtStealing",
  StolenBase: "stolenBase",
})

/** The kind of a runner play part. */
export type RunnerPlayKind = typeof RunnerPlayKind.Type

/**
 * Whether a runner play came on the pitch before it or between pitches
 * (design section 7.3).
 */
export const RunnerPlayTiming = Schema.Enum({
  OnPitch: "onPitch",
  BetweenPitches: "betweenPitches",
})

/**
 * The batter's results (design section 7.5). `reachedOnError` is the
 * design's `error`, renamed because `"error"` is also the value of
 * Effect's parse option `onExcessProperty`, which `strict.ts` must spell
 * (one string, one meaning, design section 9).
 */
export const BatterResult = Schema.Enum({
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
})

/** The types of a batted ball (design section 7.5; coordinator ruling F2). */
export const BattedBallType = Schema.Enum({
  Ground: "ground",
  Line: "line",
  Pop: "pop",
  Fly: "fly",
  GroundBunt: "groundBunt",
  PopBunt: "popBunt",
  LineBunt: "lineBunt",
})

/** The marks of a play (design section 7.5; Retrosheet modifiers). */
export const PlayMark = Schema.Enum({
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
})

/**
 * The kinds of a play's third out (design sections 7.6 and 9; OBR rule
 * 5.08(a)): a force out, the batter-runner put out before he touched
 * first, or any other out, a time play, before which a crossing counts.
 */
export const ThirdOutKind = Schema.Enum({
  Force: "force",
  BatterBeforeFirst: "batterBeforeFirst",
  TimePlay: "timePlay",
})

/** A run's earned-run mark, Retrosheet `(UR)` and `(TUR)` (section 7.5). */
export const RunMark = Schema.Enum({
  Unearned: "unearned",
  TeamUnearned: "teamUnearned",
})

/** The unearned-run status a crossing states, when marked. */
export type RunMark = typeof RunMark.Type

/** A run's RBI mark, Retrosheet `(RBI)` and `(NR)` (section 7.5). */
export const RbiMark = Schema.Enum({ Credited: "credited", Denied: "denied" })

/** The RBI ruling a crossing states, when marked. */
export type RbiMark = typeof RbiMark.Type

/** `onPitch` or `betweenPitches`. */
export type RunnerPlayTiming = typeof RunnerPlayTiming.Type

/** One batter's result. */
export type BatterResult = typeof BatterResult.Type

/** Whether this result completes the at-bat, apart from a half ending. */
export const completesAtBat = (result: BatterResult): boolean =>
  result !== BatterResult.enums.FoulFlyError

/** Whether the batter's result implies an out at first (section 7.7). */
export const batterDefaultsToOut = (result: BatterResult): boolean =>
  result === BatterResult.enums.FieldedOut ||
  result === BatterResult.enums.Strikeout

/** One type of batted ball. */
export type BattedBallType = typeof BattedBallType.Type

/** One play mark. */
export type PlayMark = typeof PlayMark.Type

/** One kind of third out. */
export type ThirdOutKind = typeof ThirdOutKind.Type
