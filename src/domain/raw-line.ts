import {
  Array as Arr, Data, Match, Option, Record as Rec, Result, Schema, Struct,
} from "effect"
import { Base, RunnerOrigin } from "./bases.ts"
import { GameEventKind, PickoffThrow } from "./events.ts"
import { PitchMarker } from "./export.ts"
import { Team } from "./game.ts"
import { RunnerOutcome } from "./outcomes.ts"
import { observedCountFields, pitchFields } from "./pitch.ts"
import { batterPlayFields, runnerPlayFields } from "./play-records.ts"
import { PlayerId } from "./players.ts"
import { batterDefaultsToOut } from "./plays.ts"
import { implicationOf, type RunnerPlayPart } from "./runner-parts.ts"
import { strictParsing } from "./strict.ts"
import { noMark } from "./unmarked.ts"

const [reached, crossing, out] = RunnerOutcome.members

/** The line supplies neither play order nor removed-force evidence. */
const unstated = Schema.OptionFromOptionalKey(Schema.Never)

const statedOutcome = Schema.OptionFromOptionalKey(Schema.Union([
  reached,
  Schema.Struct({
    ...crossing.fields,
    /** Always none: the line has no syntax for order. */
    order: unstated,
  }),
  Schema.Struct({
    ...out.fields,
    /** Always none: the line has no syntax for order. */
    order: unstated,
    /** Always none: forces are derived during replay. */
    forceRemovedAtOut: unstated,
  }),
]))

const runnerOutcomes = Schema.Struct({
  /** First-base runner's outcome, or none when unstated. */
  [Base.enums.First]: statedOutcome,
  /** Second-base runner's outcome, or none when unstated. */
  [Base.enums.Second]: statedOutcome,
  /** Third-base runner's outcome, or none when unstated. */
  [Base.enums.Third]: statedOutcome,
})

const batterOutcomes = Schema.Struct({
  ...runnerOutcomes.fields,
  /** Batter's outcome, or none when unstated. */
  [RunnerOrigin.enums.Batter]: statedOutcome,
})

const listed = Schema.Array(RunnerOrigin).check(Schema.isUnique())

const statedRunner = Schema.TaggedStruct(GameEventKind.enums.RunnerPlay, {
  ...runnerPlayFields,
  /** The outcomes explicitly stated by the line. */
  runners: runnerOutcomes,
  /** Origins named by outs and advances, in written order. */
  listed,
})

const statedBatter = Schema.TaggedStruct(GameEventKind.enums.BatterPlay, {
  ...Struct.omit(batterPlayFields, ["assertedBatter"]),
  /** Always none: the line has no syntax for a divergence mark. */
  divergence: noMark,
  /** The outcomes explicitly stated by the line. */
  runners: batterOutcomes,
  /** Origins named by outs and advances, in written order. */
  listed,
})

/**
 * A pitch sequence item as a line states it: a pitch without the
 * divergence mark, which the line has no syntax for, a pickoff throw, or
 * a runner play's place.
 */
const statedPitchItem = Schema.Union([
  Schema.TaggedStruct(GameEventKind.enums.Pitch, {
    ...pitchFields,
    /** Always none: the line has no syntax for a divergence mark. */
    divergence: noMark,
  }),
  PickoffThrow,
  Schema.TaggedStruct(PitchMarker.enums.RunnerPlay, {}),
])

const playShape = Schema.Union([statedBatter, statedRunner])

/** The play facts a line states, before state-dependent normalization (8.8). */
export const StatedPlay = playShape
  .check(Schema.makeFilter((play) => validListing(play), {
    expected: "each stated outcome listed once, with only named origins",
  }))

/** A batter or runner play with its written origin order and no implied facts. */
export type StatedPlay = typeof playShape.Type

/** The decoded context and content of a Retrosheet play line (section 8.8). */
export const RawPlayLine = Schema.Struct({
  /** One-based inning number. */
  inning: Schema.Int.check(Schema.isGreaterThan(0)),
  /** The batting team named in the line. */
  side: Team,
  /** The batter named in the line. */
  batter: PlayerId,
  /** Observed count before the play, or none for an unknown count. */
  count: Schema.OptionFromOptionalKey(Schema.Struct(observedCountFields)),
  /** Pitch sequence items, empty when the line gives none. */
  pitches: Schema.Array(statedPitchItem),
  /** Stated play, or none for a no-play line. */
  play: Schema.OptionFromOptionalKey(StatedPlay),
})

/** A raw line with its count, pitches and optional play decoded. */
export type RawPlayLine = typeof RawPlayLine.Type

const decodePlay = Schema.decodeUnknownResult(StatedPlay, strictParsing)
const decodeLine = Schema.decodeUnknownResult(RawPlayLine, strictParsing)

/** Decode the stated play strictly, refusing facts absent from the syntax. */
export const decodeStatedPlay = (
  input: unknown,
): Result.Result<StatedPlay, Schema.SchemaError> => decodePlay(input)

/** Decode a raw line strictly, including every nested play and pitch item. */
export const decodeRawPlayLine = (
  input: unknown,
): Result.Result<RawPlayLine, Schema.SchemaError> => decodeLine(input)

/** The line cannot place its third out and crossings as section 11.2 requires. */
export class PlayOrderNotDerivable extends Data.TaggedError(
  "PlayOrderNotDerivable",
)<{
  /** The entire line whose order cannot be derived. */
  readonly rawLine: RawPlayLine
}> {}

/** The origin explicitly named by a part's syntax, if it names one. */
const namedByPart = (part: RunnerPlayPart): Option.Option<RunnerOrigin> =>
  Option.map(implicationOf(part), ([origin]) => origin)

/** Origins explicitly stated as outcomes in the line. */
const statedOrigins = (play: StatedPlay): ReadonlyArray<RunnerOrigin> => {
  const runners = play.runners
  const named = (origin: Base) => Option.isSome(runners[origin])
  const bases = Arr.filter(Rec.values(Base.enums), named)
  return Match.value(play).pipe(
    Match.tag(GameEventKind.enums.BatterPlay, ({ runners }) =>
      Option.isSome(runners[RunnerOrigin.enums.Batter])
        ? Arr.prepend(bases, RunnerOrigin.enums.Batter)
        : bases),
    Match.orElse(() => bases),
  )
}

/** Other origins named by the result or parts, without deciding destinations. */
const impliedOrigins = (play: StatedPlay): ReadonlyArray<RunnerOrigin> =>
  Match.value(play).pipe(
    Match.tag(GameEventKind.enums.RunnerPlay, ({ parts }) =>
      Arr.getSomes(Arr.map(parts, namedByPart))),
    Match.tag(GameEventKind.enums.BatterPlay, ({ result, alongside }) => {
      const parts = Arr.getSomes(Arr.map(alongside, namedByPart))
      return batterDefaultsToOut(result)
        ? Arr.prepend(parts, RunnerOrigin.enums.Batter)
        : parts
    }),
    Match.exhaustive,
  )

/** The listing contains every stated outcome and only origins the line names. */
const validListing = (play: StatedPlay): boolean => {
  const stated = statedOrigins(play)
  const named = Arr.appendAll(stated, impliedOrigins(play))
  return Arr.every(stated, (origin) => Arr.contains(play.listed, origin)) &&
    Arr.every(play.listed, (origin) => Arr.contains(named, origin))
}
