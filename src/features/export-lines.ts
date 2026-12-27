import { Array as Arr, Equal, Option, Predicate, Struct } from "effect"
import { GameEventKind, type ObservedCount } from "../domain/events.ts"
import { LeftOutReason, type ExportPlay, type PlayRecord } from
  "../domain/export.ts"
import { PitchOutcome, type Count } from "../domain/pitch.ts"
import { BatterResult } from "../domain/plays.ts"
import { ballsForWalk } from "./count.ts"
import {
  appendNote, appendPlayRecord, continuingLine, flushHeld, heldCheckpoint,
  lineCount, noPlay, stopAt, type ExportCursor, type ExportRow,
} from "./export-cursor.ts"
import { batterMark, batterNote, type RecordedPlay } from "./export-divergence.ts"
import { checkPlay, writtenPlay } from "./export-play.ts"
import { sameExportState } from "./export-state.ts"

const reasons = LeftOutReason.enums

/** A terminal batter result closes the pitch history, except foul errors. */
const endsAppearance = (play: ExportPlay, row: ExportRow["row"]) =>
  row.before.half !== row.after.half ||
  row.before.inning !== row.after.inning ||
  (Predicate.isTagged(play, GameEventKind.enums.BatterPlay) &&
    play.result !== BatterResult.enums.FoulFlyError)

const signaled = (play: ExportPlay) =>
  Predicate.isTagged(play, GameEventKind.enums.BatterPlay) &&
  play.result === BatterResult.enums.IntentionalWalkSignaled

const lastAutomaticBall = (cursor: ExportCursor) =>
  Option.exists(Arr.last(cursor.held), ({ item }) =>
    Predicate.isTagged(item, GameEventKind.enums.Pitch) &&
    item.outcome === PitchOutcome.enums.AutomaticBall)

/** Use the last held pitch for runner plays, the whole field for batters. */
const checkpoint = (cursor: ExportCursor, play: ExportPlay, current: Count) =>
  Option.getOrElse(Option.orElse(heldCheckpoint(cursor), () =>
    Predicate.isTagged(play, GameEventKind.enums.BatterPlay)
      ? cursor.checkpoint
      : Option.none()), () => current)

const playLine = (
  cursor: ExportCursor, play: ExportPlay, row: ExportRow["row"],
  count: Count,
): typeof PlayRecord.Type => {
  const current = row.before.plateAppearance.count
  const context = noPlay(cursor, row.before)
  return {
    ...context,
    sources: Arr.append(context.sources, row.event),
    count: lineCount(count),
    awards: signaled(play)
      ? Option.map(current, (known) => ballsForWalk - known.balls)
      : Option.none(),
    play: Option.some(play),
  }
}

const countFor = (
  cursor: ExportCursor, play: ExportPlay, current: Count,
): Count => signaled(play)
  ? Option.map(current, (known) => ({ ...known, balls: ballsForWalk - 1 }))
  : checkpoint(cursor, play, current)

/** A known checkpoint outside the file count bounds cannot decode. */
const unreadableCount = (
  count: Count, record: typeof PlayRecord.Type, play: ExportPlay,
): boolean => (Option.isSome(count) && Option.isNone(record.count)) ||
  (signaled(play) && Option.isNone(record.awards))

/** Write a play only after validating the decoded line (rulings 8–11). */
export const writePlay = (
  cursor: ExportCursor, play: RecordedPlay, row: ExportRow["row"],
): ExportCursor => {
  const current = row.before.plateAppearance.count
  const ready = beforePlay(cursor, play, row)
  const written = writtenPlay(withoutMark(play), row.resolution)
  const count = countFor(ready, written, current)
  const record = playLine(ready, written, row, count)
  const refused = unreadableCount(count, record, written)
    ? Option.some(reasons.ReimportRefused)
    : checkPlay(record, written, row, batterMark(play))
  return Option.match(refused, {
    onNone: () => appendNote(acceptPlay(ready, record, written, row),
      batterNote(play, row)),
    onSome: (reason) => stopAt(ready, [row.event], reason),
  })
}

const withoutMark = (play: RecordedPlay): ExportPlay =>
  Predicate.isTagged(play, GameEventKind.enums.BatterPlay)
    ? Struct.omit(play, ["divergence"]) : play

/** Separate a held automatic ball from the awards of a signaled walk. */
const beforePlay = (
  cursor: ExportCursor, play: RecordedPlay, { before }: ExportRow["row"],
): ExportCursor =>
  signaled(play) && Option.isSome(before.plateAppearance.count) &&
    lastAutomaticBall(cursor)
    ? flushHeld(cursor, before)
    : cursor

const acceptPlay = (
  cursor: ExportCursor, record: typeof PlayRecord.Type,
  play: ExportPlay, row: ExportRow["row"],
): ExportCursor => endsAppearance(play, row)
  ? { ...appendPlayRecord(cursor, record), held: Arr.empty(), history: Arr.empty(),
    checkpoint: Option.none() }
  : continuingLine(cursor, record)

/** Reachability and equal-count state check for an observed count (6). */
export const observedRefusal = (
  row: ExportRow["row"], observed: typeof ObservedCount.Type,
): Option.Option<LeftOutReason> =>
  Option.flatMap(row.before.plateAppearance.count, (known) => {
    if (observed.balls < known.balls || observed.strikes < known.strikes) {
      return Option.some(reasons.ReimportRefused)
    }
    const equal = Equal.equals(known, {
      balls: observed.balls, strikes: observed.strikes,
    })
    return equal && !sameExportState(row.before, row.after)
      ? Option.some(reasons.ReimportStateDiffers)
      : Option.none()
  })

/** Observed counts have their own empty-pitches NP line (ruling 6). */
export const writeObserved = (
  cursor: ExportCursor, observed: typeof ObservedCount.Type,
  row: ExportRow["row"],
): ExportCursor => {
  const ready = flushHeld(cursor, row.before)
  return Option.match(observedRefusal(row, observed), {
    onSome: (reason) => stopAt(ready, [row.event], reason),
    onNone: () => continuingLine(ready, {
      ...noPlay(ready, row.after),
      sources: [row.event], pitches: Arr.empty(),
    }),
  })
}
