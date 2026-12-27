import { Schema, Struct } from "effect"
import { Base } from "./bases.ts"
import { RuleDivergence, UmpireCount } from "./divergence.ts"
import type { EventRef } from "./effective.ts"
import { GameEventKind, PickoffThrow, RunnerPlay } from "./events.ts"
import { Team } from "./game.ts"
import { EntryId } from "./ledger.ts"
import { observedCountFields, PendingResult, pitchFields } from "./pitch.ts"
import { PlayerId, PlayerName } from "./players.ts"
import { batterPlayFields } from "./play-records.ts"

/** The place of an earlier runner play, NP line or foul-fly error (8.8). */
export const PitchMarker = Schema.Enum({ RunnerPlay: "runnerPlayMarker" })

/** An unmarked pitch, a throw or a runner play's place in a sequence. */
export const PitchSequenceItem = Schema.Union([
  Schema.TaggedStruct(GameEventKind.enums.Pitch, pitchFields),
  PickoffThrow,
  Schema.TaggedStruct(PitchMarker.enums.RunnerPlay, {}),
])

/** One item of a plate appearance's pitch sequence. */
export type PitchSequenceItem = typeof PitchSequenceItem.Type

/** The kinds of record supplied to the export writer (T09a ruling 1). */
export const ExportRecordKind = Schema.Enum({
  GameId: "gameIdRecord",
  Version: "versionRecord",
  Info: "infoRecord",
  Start: "startRecord",
  Sub: "subRecord",
  Play: "playRecord",
  Comment: "commentRecord",
  Divergence: "divergenceRecord",
  RunnerPlaced: "runnerPlacedRecord",
  ResponsibilityOverride: "responsibilityOverrideRecord",
})

/** The reference of one effective event (section 6.8). */
const eventReference = Schema.Struct({
  /** Original record identifier. */
  entry: EntryId,
  /** Active record version identifier. */
  version: EntryId,
  /** Zero-based event index within that version. */
  item: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
}) satisfies Schema.Schema<EventRef>

const provenance = {
  /** Events written by this record, empty for a record without events. */
  sources: Schema.Array(eventReference),
}

/** Largest batting slot, with zero reserved for a nonbatting pitcher. */
const lastSlot = 9
/** Highest lineup position number, the pinch runner. */
const lastPosition = 12

const lineupFields = {
  ...provenance,
  /** Player identifier as supplied by the projection. */
  playerId: PlayerId,
  /** Player's name as supplied by the projection. */
  name: PlayerName,
  /** The player's team. */
  team: Team,
  /** Batting slot from 0 through 9, zero for a nonbatting pitcher. */
  slot: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: lastSlot })),
  /** Position number 1 through 12, including DH and pinch roles. */
  position: Schema.Int.check(
    Schema.isBetween({ minimum: 1, maximum: lastPosition }),
  ),
}

/** Identifies the game in the exported file. */
export const GameIdRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.GameId,
  {
    ...provenance,
    /** Game identifier supplied by the caller. */
    id: Schema.String,
  },
)

/** Requests the supported event-file version. */
export const VersionRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.Version, provenance,
)

/** One piece of game information supplied by the projection. */
export const InfoRecord = Schema.TaggedStruct(ExportRecordKind.enums.Info, {
  ...provenance,
  /** Information key supplied by the caller. */
  key: Schema.String,
  /** Information value supplied by the caller. */
  value: Schema.String,
})

/** One player in the starting lineup. */
export const StartRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.Start, lineupFields,
)

/** One player entering or changing position in the lineup. */
export const SubRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.Sub, lineupFields,
)

/** A normalized batter play with only the facts the writer can put on it. */
export const ExportBatterPlay = Schema.TaggedStruct(
  GameEventKind.enums.BatterPlay, Struct.omit(batterPlayFields, ["divergence"]),
)

/** A normalized play whose event field can be written. */
export const ExportPlay = Schema.Union([ExportBatterPlay, RunnerPlay])

/** The normalized batter or runner play supplied to the writer. */
export type ExportPlay = typeof ExportPlay.Type

/** One play line with its caller-supplied context (T09a ruling 1). */
export const PlayRecord = Schema.TaggedStruct(ExportRecordKind.enums.Play, {
  ...provenance,
  /** One-based inning number. */
  inning: Schema.Int.check(Schema.isGreaterThan(0)),
  /** Team currently batting. */
  team: Team,
  /** Identifier of the batter at this line. */
  batterId: PlayerId,
  /** Count to write, or none for an unknown count. */
  count: Schema.OptionFromOptionalKey(Schema.Struct(observedCountFields)),
  /** Pitch items through this play, empty if no pitches are recorded. */
  pitches: Schema.Array(PitchSequenceItem),
  /**
   * Number of automatic awards on a signaled walk, or none. The writer
   * refuses counts outside 1 through 4 (T09a ruling 6).
   */
  awards: Schema.OptionFromOptionalKey(Schema.Int),
  /** The play to write, or none for a no-play line. */
  play: Schema.OptionFromOptionalKey(ExportPlay),
})

/** A comment record, with the scorer's text. */
export const CommentRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.Comment,
  {
    ...provenance,
    /** Comment text, possibly empty. */
    text: Schema.String,
  },
)

/** A runner placed on a base. */
export const RunnerPlacedRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.RunnerPlaced,
  {
    ...provenance,
    /** Identifier of the placed runner. */
    playerId: PlayerId,
    /** Base where the runner is placed. */
    base: Base,
  },
)

/** A change to the pitching responsibility for a runner. */
export const ResponsibilityOverrideRecord = Schema.TaggedStruct(
  ExportRecordKind.enums.ResponsibilityOverride,
  {
    ...provenance,
    /** Identifier of the pitcher charged with the runner. */
    pitcherId: PlayerId,
    /** Base presently occupied by the runner. */
    base: Base,
  },
)

const divergenceKinds = RuleDivergence.enums

const divergenceFields = Schema.Struct({
  /** Empty because the preceding record already holds the marked event. */
  sources: Schema.Array(Schema.Never),
  /** The Official Baseball Rules section number for the divergence. */
  rule: Schema.String,
})

const awardedCount = Schema.Struct({
  /** Known balls and strikes when the result was awarded. */
  count: UmpireCount,
})

const missedWalk = Schema.TaggedStruct(ExportRecordKind.enums.Divergence, {
  ...divergenceFields.fields,
  /** A walk that was awarded short of four balls. */
  kind: Schema.Literal(divergenceKinds.MissedCountWalk),
  ...awardedCount.fields,
})

const missedStrikeout = Schema.TaggedStruct(
  ExportRecordKind.enums.Divergence, {
    ...divergenceFields.fields,
    /** A strikeout that was awarded short of three strikes. */
    kind: Schema.Literal(divergenceKinds.MissedCountStrikeout),
    ...awardedCount.fields,
  },
)

const missedContinuation = Schema.TaggedStruct(
  ExportRecordKind.enums.Divergence, {
    ...divergenceFields.fields,
    /** A pitch that continued a plate appearance after a terminal pitch. */
    kind: Schema.Literal(divergenceKinds.MissedCountContinued),
    /** The umpire's count before the continuing pitch. */
    umpireCount: UmpireCount,
    /** The terminal result the umpire passed over. */
    pending: Schema.Literals([
      PendingResult.enums.FourthBall, PendingResult.enums.ThirdStrike,
    ]),
  },
)

const improperReentry = Schema.TaggedStruct(
  ExportRecordKind.enums.Divergence, {
    ...divergenceFields.fields,
    /** A substitution that brought back a player who had left the game. */
    kind: Schema.Literal(divergenceKinds.ImproperReentry),
  },
)

/** A note identifying a divergence immediately after its written record. */
export const DivergenceRecord = Schema.Union([
  missedWalk, missedStrikeout, missedContinuation, improperReentry,
])

/** The facts needed to explain one marked event in the exported file. */
export type DivergenceRecord = typeof DivergenceRecord.Type

/** A record supplied to the writer, in file order (section 11.5). */
export const ExportRecord = Schema.Union([
  GameIdRecord, VersionRecord, InfoRecord, StartRecord, SubRecord, PlayRecord,
  CommentRecord, DivergenceRecord, RunnerPlacedRecord,
  ResponsibilityOverrideRecord,
])

/** One record of the export projection. */
export type ExportRecord = typeof ExportRecord.Type
