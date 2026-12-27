import { Array as Arr, Option, Predicate } from "effect"
import type { EventRef } from "../domain/effective.ts"
import type { GameEvent } from "../domain/events.ts"
import type { DivergenceRecord } from "../domain/export-records.ts"
import {
  ExportRecordKind, LeftOutReason, PitchMarker, type ExportRecord,
  type LeftOut, type PitchSequenceItem, type PlayRecord,
} from "../domain/export.ts"
import { GameEventKind } from "../domain/events.ts"
import { Balls, Strikes, type Count } from "../domain/pitch.ts"
import { ReplayOutcome, type ReplayRow } from "../domain/replay.ts"
import type { GameState } from "../domain/state.ts"
import { battingTeam } from "./sides.ts"
import type { Inconsistency } from "./step.ts"

/** An applied row together with the effective event it describes. */
export interface ExportRow {
  /** The event applied by replay. */
  readonly input: GameEvent
  /** The replay row with its complete before and after states. */
  readonly row: Extract<ReplayRow<Inconsistency>, {
    readonly _tag: typeof ReplayOutcome.enums.Applied
  }>
}

/** A held pitch or throw, with its source and count checkpoint. */
export interface HeldItem {
  /** The pitch or throw to write. */
  readonly item: PitchSequenceItem
  /** Its effective reference. */
  readonly ref: EventRef
  /** The count immediately before this item. */
  readonly count: Count
  /** Note to emit with the line that carries this item, if marked. */
  readonly note: Option.Option<DivergenceRecord>
}

/** The projection accumulated while walking the applied rows. */
export interface ExportCursor {
  /** Written records in file order. */
  readonly records: ReadonlyArray<ExportRecord>
  /** Omitted references and reasons. */
  readonly leftOut: ReadonlyArray<LeftOut>
  /** Pitch items written so far in the current appearance. */
  readonly history: ReadonlyArray<PitchSequenceItem>
  /** Items awaiting the next line. */
  readonly held: ReadonlyArray<HeldItem>
  /** Count before the last pitch written, if there was one. */
  readonly checkpoint: Option.Option<Count>
  /** Placed-runner choices awaiting the half's adjustment record. */
  readonly placement: ReadonlyArray<EventRef>
  /** Whether the current half's adjustment has been written. */
  readonly placed: boolean
  /** Whether export has stopped on an unwritable event. */
  readonly stopped: boolean
}

/** Begin the scan after writing the setup. */
export const initialCursor = (records: ReadonlyArray<ExportRecord>):
  ExportCursor => ({
  records, leftOut: Arr.empty(), history: Arr.empty(), held: Arr.empty(),
  checkpoint: Option.none(),
  placement: Arr.empty(), placed: false, stopped: false,
})

/** Append a record to the file. */
export const appendRecord = (cursor: ExportCursor, record: ExportRecord):
  ExportCursor => ({ ...cursor, records: Arr.append(cursor.records, record) })

/** Append a note for the preceding record's event, if it was marked. */
export const appendNote = (
  cursor: ExportCursor, note: Option.Option<DivergenceRecord>,
): ExportCursor => Option.match(note, {
  onNone: () => cursor,
  onSome: (record) => appendRecord(cursor, record),
})

/** Append a play line followed by the notes for the pitches it holds. */
export const appendPlayRecord = (
  cursor: ExportCursor, record: typeof PlayRecord.Type,
): ExportCursor => ({
  ...cursor,
  records: Arr.appendAll(Arr.append(cursor.records, record),
    Arr.getSomes(Arr.map(cursor.held, ({ note }) => note))),
})

/** All the held effective references, in their recorded order. */
export const heldRefs = (cursor: ExportCursor) =>
  Arr.map(cursor.held, (held) => held.ref)

/** Record omissions with the supplied reason. */
export const omitEvents = (
  cursor: ExportCursor, refs: ReadonlyArray<EventRef>, reason: LeftOutReason,
): ExportCursor => ({
  ...cursor,
  leftOut: Arr.appendAll(cursor.leftOut, Arr.map(refs,
    (event) => ({ event, reason }))),
})

/** Stop on an unwritable line, accounting for held items and placement. */
export const stopAt = (
  cursor: ExportCursor, refs: ReadonlyArray<EventRef>, reason: LeftOutReason,
): ExportCursor => {
  const waiting = Arr.appendAll(cursor.placement, heldRefs(cursor))
  return {
    ...omitEvents(cursor, Arr.appendAll(waiting, refs), reason),
    held: Arr.empty(), placement: Arr.empty(), stopped: true,
  }
}

/** The count before the last held pitch, if the line has a pitch. */
export const heldCheckpoint = (cursor: ExportCursor): Option.Option<Count> =>
  Option.map(Arr.findLast(cursor.held, ({ item }) =>
    Predicate.isTagged(item, GameEventKind.enums.Pitch)), ({ count }) => count)

/** The whole appearance's pitch field through the current held items. */
export const wholePitches = (cursor: ExportCursor) =>
  Arr.appendAll(cursor.history, Arr.map(cursor.held, ({ item }) => item))

/** Convert a replay count to the bounded count of a play line. */
export const lineCount = (count: Count): typeof PlayRecord.Type["count"] =>
  Option.flatMap(count, (known) => Option.gen(function* () {
    const balls = yield* Balls.makeOption(known.balls)
    const strikes = yield* Strikes.makeOption(known.strikes)
    return { balls, strikes }
  }))

/** Context for an NP line at its point in replay (ruling 8). */
export const noPlay = (cursor: ExportCursor, state: GameState):
  typeof PlayRecord.Type => ({
  _tag: ExportRecordKind.enums.Play, sources: heldRefs(cursor),
  inning: state.inning, team: battingTeam(state.half),
  batterId: state.plateAppearance.batter,
  count: lineCount(state.plateAppearance.count),
  pitches: wholePitches(cursor), awards: Option.none(), play: Option.none(),
})

/** Record a continuing line and remember its marker and pitch checkpoint. */
export const continuingLine = (
  cursor: ExportCursor, record: typeof PlayRecord.Type,
): ExportCursor => ({
  ...appendPlayRecord(cursor, record),
  history: Arr.append(wholePitches(cursor), {
    _tag: PitchMarker.enums.RunnerPlay,
  }),
  checkpoint: Option.orElse(heldCheckpoint(cursor), () => cursor.checkpoint),
  held: Arr.empty(),
})

/** Flush the held events, with an NP line even if none when requested. */
export const flushHeld = (
  cursor: ExportCursor, state: GameState, required = false,
): ExportCursor => required || Arr.isReadonlyArrayNonEmpty(cursor.held)
  ? continuingLine(cursor, noPlay(cursor, state))
  : cursor

/** Discard held events at a call or the end of an open appearance. */
export const omitHeld = (cursor: ExportCursor): ExportCursor => ({
  ...omitEvents(cursor, heldRefs(cursor), LeftOutReason.enums.NotInSubset),
  held: Arr.empty(),
})
