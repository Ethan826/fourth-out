import { Schema } from "effect"
import { Base } from "./bases.ts"
import type { EventRef } from "./effective.ts"
import { BatterPlay, PickoffThrow, Pitch, RunnerPlay } from "./events.ts"
import { Team } from "./game.ts"
import { EntryId } from "./ledger.ts"
import { observedCountFields } from "./pitch.ts"
import { PlayerId, PlayerName } from "./players.ts"

/** The marker of a runner play in a plate appearance (section 8.8). */
export const PitchMarker = Schema.Enum({ RunnerPlay: "runnerPlayMarker" })

/** A pitch, throw or runner play's place in a pitch sequence. */
export const PitchSequenceItem = Schema.Union([
  Pitch,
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

/** A normalized play whose event field can be written (section 7.5). */
export const ExportPlay = Schema.Union([BatterPlay, RunnerPlay])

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
