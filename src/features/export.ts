import {
  Array as Arr, Data, Equal, Match, Option, Order, Predicate, Result, Struct,
} from "effect"
import { Base } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import { GameEventKind, type Pitch, type Substitution } from "../domain/events.ts"
import {
  ExportRecordKind, ExportResultKind, LeftOutReason,
  type ExportHeader, type ExportResult, type LeftOut,
} from "../domain/export.ts"
import type { Game } from "../domain/game-ledger.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import type { EntryId } from "../domain/ledger.ts"
import { PendingResult, type Count } from "../domain/pitch.ts"
import { ReplayOutcome, ReplayResult } from "../domain/replay.ts"
import { ReachedOnTag, type GameState } from "../domain/state.ts"
import {
  appendNote, appendRecord, flushHeld, initialCursor, omitEvents,
  omitHeld, stopAt,
  type ExportCursor, type ExportRow,
} from "./export-cursor.ts"
import { pitchNote, reentryNote } from "./export-divergence.ts"
import { writeObserved, writePlay } from "./export-lines.ts"
import { openingRecords, substitutionRecord } from "./export-opening.ts"
import { sameExportState } from "./export-state.ts"
import { replay, type Replay } from "./replay.ts"

/** Replay refused an effective event (section 11.5). */
export class ExportOfInconsistentGame extends Data.TaggedError(
  "ExportOfInconsistentGame",
)<{
  /** The first refused effective event. */
  readonly refused: EventRef
}> {}

/** Replay could not start from the effective setup (section 11.5). */
export class ExportOfRefusedSetup extends Data.TaggedError(
  "ExportOfRefusedSetup",
)<{
  /** The original setup identifier. */
  readonly setup: EntryId
  /** The active setup version identifier. */
  readonly version: EntryId
}> {}

/** Why a game cannot be projected at all. */
export type ExportRefusal = ExportOfInconsistentGame | ExportOfRefusedSetup

const kinds = GameEventKind.enums
const records = ExportRecordKind.enums
const reasons = LeftOutReason.enums

/** Replay and project the game into file records and omissions (T09c). */
export const projectForExport = (
  game: Game, header: ExportHeader,
): Result.Result<ExportResult, ExportRefusal> =>
  Match.valueTags(replay(game), {
    [ReplayResult.enums.SetupRefused]: ({ refusal: { setup, version } }) =>
      Result.fail(new ExportOfRefusedSetup({ setup, version })),
    [ReplayResult.enums.Replayed]: (played) => project(game, header, played),
  })

type Replayed = Extract<Replay, {
  readonly _tag: typeof ReplayResult.enums.Replayed
}>

const project = (
  game: Game, header: ExportHeader, played: Replayed,
): Result.Result<ExportResult, ExportRefusal> => {
  const refused = Arr.findFirst(played.rows,
    (row) => Predicate.isTagged(row, ReplayOutcome.enums.Refused))
  const rows = Arr.getSomes(Arr.map(Arr.zip(game.events, played.rows),
    ([{ event }, row]) => Predicate.isTagged(row, ReplayOutcome.enums.Applied)
      ? Option.some({ input: event, row }) : Option.none()))
  return Option.match(refused, {
    onSome: ({ event }) => Result.fail(
      new ExportOfInconsistentGame({ refused: event })),
    onNone: () => Result.succeed(projectRows(game, header, rows, played.initial)),
  })
}

const projectRows = (
  game: Game, header: ExportHeader, rows: ReadonlyArray<ExportRow>,
  initial: GameState,
): ExportResult => {
  const start = initialCursor(openingRecords(game.setup.setup, header))
  const cursor = Arr.reduce(rows, start, scan)
  const last = Option.getOrElse(
    Option.map(Arr.last(rows), ({ row }) => row.after), () => initial)
  const done = omitHeld(cursor.stopped ? cursor : place(cursor, last))
  const eventIndex = ({ event }: LeftOut) => Option.getOrElse(
    Arr.findFirstIndex(rows, ({ row }) => Equal.equals(event, row.event)),
    () => Arr.length(rows))
  const leftOut = Arr.sortWith(done.leftOut, eventIndex, Order.Number)
  const incomplete = Arr.some(rows, (row) =>
    changesState(row) && Arr.some(leftOut,
      (each) => Equal.equals(each.event, row.row.event)))
  return {
    _tag: incomplete ? ExportResultKind.enums.Incomplete
      : ExportResultKind.enums.Complete,
    projection: { setup: game.setup.setup, records: done.records, leftOut },
  }
}

/** Whether omitting an event makes the export incomplete (ruling 12). */
export const changesState = ({ input, row }: ExportRow): boolean =>
  !Predicate.isTagged(input, kinds.GameCalled) &&
  !sameExportState(row.before, row.after)

/** Emit the adjustment once, using the runner at the writing point. */
const place = (cursor: ExportCursor, state: GameState): ExportCursor =>
  cursor.placed ? cursor : Option.match(state.bases[Base.enums.Second], {
    onNone: () => cursor,
    onSome: (runner) =>
      Predicate.isTagged(runner.reachedOn, ReachedOnTag.enums.PlacedOnBase)
        ? { ...appendRecord(cursor, {
          _tag: records.RunnerPlaced, sources: cursor.placement,
          playerId: runner.player, base: Base.enums.Second,
        }), placement: Arr.empty(), placed: true }
        : cursor,
  })

/** A line carrying held pitches must follow the half's adjustment. */
const placeBeforeHeld = (
  cursor: ExportCursor, state: GameState,
): ExportCursor =>
  Arr.isReadonlyArrayNonEmpty(cursor.held) ? place(cursor, state) : cursor

const scan = (cursor: ExportCursor, item: ExportRow): ExportCursor => {
  const next = cursor.stopped
    ? omitEvents(cursor, [item.row.event], reasons.ReimportStateDiffers)
    : scanActive(cursor, item)
  return item.row.before.half !== item.row.after.half ||
    item.row.before.inning !== item.row.after.inning
    ? { ...next, placed: false, placement: Arr.empty() }
    : next
}

const scanActive = (cursor: ExportCursor, item: ExportRow): ExportCursor =>
  Match.valueTags(item.input, {
    [kinds.Pitch]: (event) => holdPitch(cursor, item.row, event),
    [kinds.PickoffThrow]: (event) => hold(cursor, {
      item: event, ref: item.row.event,
      count: item.row.before.plateAppearance.count, note: Option.none(),
    }),
    [kinds.BatterPlay]: (play) => writePlay(
      place(cursor, item.row.before), play, item.row),
    [kinds.RunnerPlay]: (play) => writePlay(
      place(cursor, item.row.before), play, item.row),
    [kinds.GameCalled]: () => omitEvents(
      omitHeld(cursor), [item.row.event], reasons.NotInSubset),
    [kinds.Comment]: () => otherRecord(cursor, item),
    [kinds.Substitution]: () => otherRecord(cursor, item),
    [kinds.ObservedCount]: () => otherRecord(cursor, item),
    [kinds.ResponsibilityOverride]: () => otherRecord(cursor, item),
    [kinds.PlacedRunner]: () => otherRecord(cursor, item),
    [kinds.BattingOrderAdjustment]: () =>
      stopAt(cursor, [item.row.event], reasons.NotInSubset),
  })

const hold = (cursor: ExportCursor, item: ExportCursor["held"][number]):
  ExportCursor => ({ ...cursor, held: Arr.append(cursor.held, item) })

/** The umpire's count replaces the superseded count before a marked pitch. */
const holdPitch = (
  cursor: ExportCursor, row: ExportRow["row"], pitch: typeof Pitch.Type,
): ExportCursor => {
  const { count, pending } = row.before.plateAppearance
  const checkpoint: Count = Option.map(pitch.divergence,
    ({ umpireCount }) => umpireCount)
  return hold(cursor, {
    item: Struct.omit(pitch, ["divergence"]), ref: row.event,
    count: Option.orElse(checkpoint, () => count),
    note: Option.flatMap(pitch.divergence, (mark) => pitchNote(mark, pending)),
  })
}

/** A pending terminal pitch cannot be separated from its play (ruling 4). */
const otherRecord = (cursor: ExportCursor, item: ExportRow): ExportCursor =>
  item.row.before.plateAppearance.pending === PendingResult.enums.Open ||
    Predicate.isTagged(item.row.before.status, GameStatusTag.enums.GameEnded)
    ? writeOther(cursor, item)
    : Predicate.isTagged(item.input, kinds.Comment)
      ? omitEvents(cursor, [item.row.event], reasons.NotInSubset)
      : stopAt(cursor, [item.row.event], reasons.NotInSubset)

/** Every substitution needs a preceding NP, even without held pitches. */
const writeSubstitution = (
  cursor: ExportCursor, sub: typeof Substitution.Type, row: ExportRow["row"],
): ExportCursor => {
  const ready = flushHeld(placeBeforeHeld(cursor, row.before), row.before, true)
  const written = appendRecord(ready, substitutionRecord(sub, row.event))
  return appendNote(written, Option.map(sub.divergence, reentryNote))
}

const writeOther = (cursor: ExportCursor, { input, row }: ExportRow):
  ExportCursor => Match.value(input).pipe(
  Match.tag(kinds.Comment, ({ text }) => appendRecord(
    flushHeld(placeBeforeHeld(cursor, row.before), row.before), {
      _tag: records.Comment, sources: [row.event], text,
    })),
  Match.tag(kinds.Substitution, (sub) => writeSubstitution(cursor, sub, row)),
  Match.tag(kinds.ObservedCount, (count) =>
    writeObserved(place(cursor, row.before), count, row)),
  Match.tag(kinds.ResponsibilityOverride, ({ base, responsiblePitcher }) =>
    appendRecord(flushHeld(place(cursor, row.before), row.before), {
      _tag: records.ResponsibilityOverride, sources: [row.event],
      base, pitcherId: responsiblePitcher,
    })),
  Match.tag(kinds.PlacedRunner, () =>
    cursor.placed ? stopAt(cursor, [row.event], reasons.NotInSubset)
      : { ...cursor, placement: Arr.append(cursor.placement, row.event) }),
  Match.orElse(() => stopAt(cursor, [row.event], reasons.NotInSubset)),
)
