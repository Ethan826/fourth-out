import { DateTime, Option, Schema } from "effect"
import type { EventRef } from "./effective.ts"
import type { ExportRecord } from "./export-records.ts"
import type { GameSetup } from "./game.ts"

export {
  CommentRecord, ExportPlay, ExportRecord, ExportRecordKind, GameIdRecord,
  InfoRecord, PitchMarker, PitchSequenceItem, PlayRecord,
  ResponsibilityOverrideRecord, RunnerPlacedRecord, StartRecord, SubRecord,
  VersionRecord,
} from "./export-records.ts"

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
