import { DateTime, Option, Schema } from "effect"
import { Base } from "./bases.ts"
import type { EventRef } from "./effective.ts"
import { PickoffThrow, RunnerPlay } from "./events.ts"
import { type GameSetup, Team } from "./game.ts"
import { EntryId } from "./ledger.ts"
import { observedCountFields } from "./pitch.ts"
import { PlayerId, PlayerName } from "./players.ts"
import { UnmarkedBatterPlay, UnmarkedPitch } from "./unmarked.ts"

/** The place of an earlier runner play, NP line or foul-fly error (8.8). */
export const PitchMarker = Schema.Enum({ RunnerPlay: "runnerPlayMarker" })

/** An unmarked pitch, a throw or a runner play's place in a sequence. */
export const PitchSequenceItem = Schema.Union([
  UnmarkedPitch,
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

/** A normalized unmarked play whose event field can be written (7.5). */
export const ExportPlay = Schema.Union([UnmarkedBatterPlay, RunnerPlay])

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

/** A record supplied to the writer, in file order (section 11.5). */
export const ExportRecord = Schema.Union([
  GameIdRecord, VersionRecord, InfoRecord, StartRecord, SubRecord, PlayRecord,
  CommentRecord, RunnerPlacedRecord, ResponsibilityOverrideRecord,
])

/** One record of the export projection. */
export type ExportRecord = typeof ExportRecord.Type
/** Why an effective event has no written record (section 11.5). */
export const LeftOutReason = Schema.Enum({
  ReimportRefused: "reimportRefused",
  ReimportStateDiffers: "reimportStateDiffers",
  NotInSubset: "notInSubset",
})
/** The reason an event cannot be written. */
export type LeftOutReason = typeof LeftOutReason.Type
/** One omitted effective event and its reason (section 11.5). */
export interface LeftOut {
  /** The omitted event's exact active reference. */
  readonly event: EventRef
  /** Why the event has no record. */
  readonly reason: LeftOutReason
}
/** The file records and omissions of an export (section 11.5). */
export interface ExportProjection {
  /** The setup in force. */
  readonly setup: GameSetup
  /** Records in file order. */
  readonly records: ReadonlyArray<ExportRecord>
  /** Effective events without a written record, in game order. */
  readonly leftOut: ReadonlyArray<LeftOut>
}
/** Whether every state-changing event other than a call was written. */
export const ExportResultKind = Schema.Enum({
  Complete: "exportComplete",
  Incomplete: "exportIncomplete",
})
/** The classification of an export's omissions. */
export type ExportResultKind = typeof ExportResultKind.Type
/** The projection classified by its completeness (ruling 12). */
export type ExportResult =
  | { readonly _tag: typeof ExportResultKind.enums.Complete
      /** The setup, written records and omitted events. */
      readonly projection: ExportProjection }
  | { readonly _tag: typeof ExportResultKind.enums.Incomplete
      /** The setup, written records and omitted events. */
      readonly projection: ExportProjection }

const earliestYear = 1000
const latestYear = 9999
const monthsPerYear = 12
const longestMonth = 31
const lastGameNumber = 2
/** Calendar date with a four-digit year (ruling 2). */
const calendarDate = Schema.Struct({
  /** Calendar year, 1000 through 9999. */
  year: Schema.Int.check(
    Schema.isBetween({ minimum: earliestYear, maximum: latestYear })),
  /** Calendar month, 1 through 12. */
  month: Schema.Int.check(
    Schema.isBetween({ minimum: 1, maximum: monthsPerYear })),
  /** Day of the month, including February's leap day when valid. */
  day: Schema.Int.check(
    Schema.isBetween({ minimum: 1, maximum: longestMonth })),
}).check(Schema.makeFilter((date) =>
  Option.exists(DateTime.make(date), (instant) => {
    const parts = DateTime.toPartsUtc(instant)
    return parts.year === date.year && parts.month === date.month &&
      parts.day === date.day
  })))
/** Caller-supplied game identification and date (ruling 2). */
export const ExportHeader = Schema.Struct({
  /** Nonempty identifier for the file's id record. */
  id: Schema.NonEmptyString,
  /** A real Gregorian calendar date. */
  date: calendarDate,
  /** Game number, zero for a single game, one or two for a doubleheader. */
  number: Schema.Int.check(
    Schema.isBetween({ minimum: 0, maximum: lastGameNumber })),
})
/** The caller-supplied header of the export. */
export type ExportHeader = typeof ExportHeader.Type
