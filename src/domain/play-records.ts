/**
 * The fields of the two play records (design sections 7.4 and 7.5). They
 * are tagged with their event kind in `src/domain/events.ts`, which
 * defines `GameEventKind`.
 */
import {
  Array as Arr,
  HashSet,
  Option,
  Record as Rec,
  Schema,
  SchemaTransformation,
} from "effect"
import { BatterPlayDivergence } from "./divergence.ts"
import { BatterPlayOutcomes, RunnerPlayOutcomes } from "./outcomes.ts"
import { PlayerId } from "./players.ts"
import {
  BattedBallType,
  BatterResult,
  PlayMark,
  RunnerPlayTiming,
} from "./plays.ts"
import { FieldingPosition } from "./positions.ts"
import { RunnerPlayPart } from "./runner-parts.ts"

/**
 * A hit location, kept as the text written, never empty (section 7.5).
 * Branded so that only a decoder or `Location.makeOption` makes one
 * (review mxq6fkan-how1ag, F2).
 */
export const Location = Schema.NonEmptyString.pipe(Schema.brand("Location"))

/**
 * A batted ball's recorded description (design section 7.5 and coordinator
 * ruling F2). At least one fact is required. The brand holds that rule in the
 * type (review mxq72spc-54wzcz, F2). A decoder or `BattedBall.makeOption`
 * checks it, and the constructor gives none for a ball with neither fact. A
 * spread copy can keep the brand and drop both facts, which the encoder
 * refuses.
 */
export const BattedBall = Schema.Struct({
  /**
   * The batted ball's type, or none if only the location is given (coordinator
   * ruling 4 and review mxq6fkan-how1ag, F4).
   */
  type: Schema.OptionFromOptionalKey(BattedBallType),
  /**
   * The batted ball's location, or none if only its type is given (coordinator
   * ruling 4 and review mxq6fkan-how1ag, F4).
   */
  location: Schema.OptionFromOptionalKey(Location),
})
  .check(
    Schema.makeFilter((ball) => statesAFact(ball), {
      expected: "a batted ball with a type, a location or both",
    }),
  )
  .pipe(Schema.brand("BattedBall"))

/** A batted ball with at least one recorded fact, as the brand records. */
export type BattedBall = typeof BattedBall.Type

/**
 * The marks of a play as a set (coordinator ruling 3; review
 * mxq6fkan-how1ag, F3). Decoded, it is a `HashSet`, so the same marks in
 * any order are one equal value. Encoded, it is a list with no repeat,
 * and encoding writes it in the order of `PlayMark`, so each set has one
 * spelling.
 */
export const PlayMarkSet = Schema.Array(PlayMark)
  .check(Schema.isUnique())
  .pipe(
    Schema.decodeTo(
      Schema.HashSet(PlayMark),
      SchemaTransformation.transform({
        decode: (marks: ReadonlyArray<PlayMark>) => setOfMarks(marks),
        encode: (marks: HashSet.HashSet<PlayMark>) => marksInOrder(marks),
      }),
    ),
  )

/** The fields of a runner play event (design section 7.4). */
export const runnerPlayFields = {
  /** One or more parts identifying the runner actions in the play. */
  parts: Schema.NonEmptyArray(RunnerPlayPart),
  /** Whether the runner play occurred on the pitch or between pitches. */
  timing: RunnerPlayTiming,
  /** The outcomes the scorer states for runners who were on base. */
  runners: RunnerPlayOutcomes,
}

/**
 * The fields of a batter play event, the normalized play record (design
 * section 7.5).
 */
export const batterPlayFields = {
  /** The batter's recorded result for the play. */
  result: BatterResult,
  /**
   * The fielders who handled the ball for the batter's result, in order. Empty
   * if none are supplied.
   */
  fielders: Schema.Array(FieldingPosition),
  /**
   * The player the scorer says was batting. The design's batter field is named
   * `assertedBatter` because `batter` already names a runner origin (design
   * section 9).
   */
  assertedBatter: PlayerId,
  /**
   * The runner-play parts on the same pitch as the batter play, empty when
   * none are recorded.
   */
  alongside: Schema.Array(RunnerPlayPart),
  /**
   * The batted ball's type, location or both. Omit the field if neither fact
   * was recorded.
   */
  battedBall: Schema.OptionFromOptionalKey(BattedBall),
  /**
   * The play's scoring marks as a set (coordinator ruling 3), empty if the
   * scorer gives none.
   */
  marks: PlayMarkSet,
  /** The outcomes the scorer states for the batter and runners. */
  runners: BatterPlayOutcomes,
  /**
   * The mark of a walk or strikeout on a count that falls short of it, or
   * none for a play on a count that allows it (T06g ruling 2). The key is
   * left out when there is none.
   */
  divergence: Schema.OptionFromOptionalKey(BatterPlayDivergence),
}

/** Whether a batted ball states its type, its location, or both. */
const statesAFact = (ball: {
  readonly type: Option.Option<unknown>
  readonly location: Option.Option<unknown>
}): boolean => Option.isSome(ball.type) || Option.isSome(ball.location)

/** The set of some marks, which the encoded list holds with no repeat. */
const setOfMarks = (
  marks: ReadonlyArray<PlayMark>,
): HashSet.HashSet<PlayMark> => HashSet.fromIterable(marks)

/** Whether a mark is in the set. */
const isMarkIn =
  (marks: HashSet.HashSet<PlayMark>) =>
  (mark: PlayMark): boolean =>
    HashSet.has(marks, mark)

/** The marks of a set, in the order of `PlayMark`: one spelling per set. */
const marksInOrder = (
  marks: HashSet.HashSet<PlayMark>,
): ReadonlyArray<PlayMark> =>
  Arr.filter(Rec.values(PlayMark.enums), isMarkIn(marks))
