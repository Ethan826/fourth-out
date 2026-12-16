/**
 * The fields of the two play records (design sections 7.4 and 7.5). They
 * are tagged with their event kind in `src/domain/events.ts`, which
 * defines `GameEventKinds`.
 */
import {
  Array as Arr,
  HashSet,
  Option,
  Record as Rec,
  Schema,
  SchemaTransformation,
} from "effect"
import { BatterPlayOutcomes, RunnerPlayOutcomes } from "./outcomes.ts"
import { PlayerId } from "./players.ts"
import {
  BattedBallType,
  BatterResult,
  PlayMark,
  PlayMarks,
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
 * A batted ball (design section 7.5; coordinator ruling F2): its type and
 * its location, each an `Option`, since each may be stated alone
 * (coordinator ruling 4; review mxq6fkan-how1ag, F4). A batted ball with
 * neither has no form: the check refuses it, and the play leaves
 * `battedBall` out instead. The brand holds that rule in the type (review
 * mxq72spc-54wzcz, F2): a value comes from a decoder or from the
 * checked constructor `BattedBall.makeOption`, which gives none for a
 * ball with neither fact. A spread copy of a ball keeps the brand, so the
 * type cannot refuse a copy that drops both; the encoder does.
 */
export const BattedBall = Schema.Struct({
  type: Schema.OptionFromOptionalKey(BattedBallType),
  location: Schema.OptionFromOptionalKey(Location),
})
  .check(
    Schema.makeFilter((ball) => statesAFact(ball), {
      expected: "a batted ball with a type, a location or both",
    }),
  )
  .pipe(Schema.brand("BattedBall"))

/**
 * A batted ball's type and location, at least one of them present, as the
 * brand records.
 */
export type BattedBall = typeof BattedBall.Type

/**
 * The marks of a play as a set (coordinator ruling 3; review
 * mxq6fkan-how1ag, F3). Decoded, it is a `HashSet`, so the same marks in
 * any order are one equal value. Encoded, it is a list with no repeat,
 * and encoding writes it in the order of `PlayMarks`, so each set has one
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

/**
 * The fields of a `runnerPlay` event (design section 7.4): one or more
 * parts, its timing, and the outcomes it states for runners on base.
 */
export const runnerPlayFields = {
  parts: Schema.NonEmptyArray(RunnerPlayPart),
  timing: RunnerPlayTiming,
  runners: RunnerPlayOutcomes,
}

/**
 * The fields of a `batterPlay` event, the normalized play record (design
 * section 7.5): the result, the fielders in order, the asserted batter, a
 * runner play on the same pitch, the batted ball if stated, the marks as
 * a set (coordinator ruling 3), and the stated outcomes. The design's
 * `batter` is named `assertedBatter`, since `batter` is a value of
 * `RunnerOrigins` (one string, one meaning, design section 9).
 */
export const batterPlayFields = {
  result: BatterResult,
  fielders: Schema.Array(FieldingPosition),
  assertedBatter: PlayerId,
  alongside: Schema.Array(RunnerPlayPart),
  battedBall: Schema.OptionFromOptionalKey(BattedBall),
  marks: PlayMarkSet,
  runners: BatterPlayOutcomes,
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

/** The marks of a set, in the order of `PlayMarks`: one spelling per set. */
const marksInOrder = (
  marks: HashSet.HashSet<PlayMark>,
): ReadonlyArray<PlayMark> => Arr.filter(Rec.values(PlayMarks), isMarkIn(marks))
