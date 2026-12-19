import { Array as Arr, Data, Option, Predicate, Record as Rec, Result, String as Str } from "effect"
import type { EventRef } from "../../src/domain/effective.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { ExportRecordKind, type PlayRecord } from "../../src/domain/export.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { ballsForWalk } from "../../src/features/count.ts"
import type { ExportRow } from "../../src/features/export-cursor.ts"
import { replay, currentState } from "../../src/features/replay.ts"
import { matchedPlay, readGames, rowsMatch, type FileRecord, type Row } from "./input.ts"
import { sourceKey, type PairedGame, type PairedPlay, type PreparedGame } from "./export-types.ts"

const kinds = GameEventKind.enums
type Line = typeof PlayRecord.Type

/** A round-trip pairing failure with its named report result and record location. */
export class PairingFailure extends Data.TaggedError("PairingFailure")<{
  /** The named failure kind, distinguishing replay and provenance from row matching. */
  readonly kind: string
  /** Zero-based projected record index, absent for game-level failures. */
  readonly recordIndex?: number
}> {}

type PlayCheckpoint = Omit<PairedPlay, "row" | "evidence" | "original"> & {
  readonly source: EventRef
  readonly fileLine: FileRecord
}

const endsAppearance = ({ input, row }: ExportRow) =>
  row.before.half !== row.after.half || row.before.inning !== row.after.inning ||
  (Predicate.isTagged(input, kinds.BatterPlay) &&
    input.result !== BatterResult.enums.FoulFlyError)

const isPitch = ({ input }: ExportRow) => Predicate.isTagged(input, kinds.Pitch)

/** Count checkpoint derived from replay, including earlier NP lines. */
const checkpoint = (
  line: Line, play: ExportRow, lastPitch: ExportRow | undefined,
) => {
  const current = play.row.before.plateAppearance.count
  if (Predicate.isTagged(play.input, kinds.BatterPlay) &&
    play.input.result === BatterResult.enums.IntentionalWalkSignaled) {
    return Option.map(current, (known) => ({ ...known, balls: ballsForWalk - 1 }))
  }
  const hasPitch = line.pitches.some((item) => Predicate.isTagged(item, kinds.Pitch))
  return hasPitch && lastPitch !== undefined
    ? lastPitch.row.before.plateAppearance.count : current
}

const evidenceFor = (
  prepared: PreparedGame, line: Line, row: Row, lineNumber: number,
  offset: number, source: EventRef, text: string,
) => {
  const original = prepared.originals.get(sourceKey(source))
  return {
    game: prepared.id, exportedEventId: row.EVENT_ID ?? Str.empty,
    exportedLineNumber: lineNumber + offset,
    exportedLine: text,
    sources: line.sources,
    ...(original === undefined ? Rec.empty() : {
      originalEventId: original.row.EVENT_ID ?? Str.empty,
      originalLineNumber: original.record.lineNumber,
      originalLine: prepared.originalLines[original.record.lineNumber - 1] ??
        Str.empty,
    }),
  }
}

/** Match exported non-NP lines to consecutive rows, retaining exact sources. */
export const pairPlays = (
  prepared: PreparedGame, rows: ReadonlyArray<Row>, offset = 0,
): Result.Result<PairedGame, PairingFailure> => {
  const file = readGames(prepared.text)[0]
  if (file === undefined) return Result.fail(new PairingFailure({
    kind: "exportedGameNotRead",
  }))
  const played = replay(prepared.game)
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return Result.fail(new PairingFailure({ kind: "exportReplayRefused" }))
  }
  const applied = prepared.game.events.flatMap(({ event }, index) => {
    const row = played.rows[index]
    return row !== undefined && Predicate.isTagged(row, ReplayOutcome.enums.Applied)
      ? [{ input: event, row }] : Arr.empty()
  })
  const final = currentState(played)
  if (Result.isFailure(final)) {
    return Result.fail(new PairingFailure({ kind: "exportCurrentStateRefused" }))
  }
  const checkpoints = collectPlays(prepared, applied, file.records)
  if (Result.isFailure(checkpoints)) return Result.fail(checkpoints.failure)
  if (checkpoints.success.length !== file.records.filter(matchedPlay).length) {
    return Result.fail(new PairingFailure({ kind: "exportPlayRecordMissing" }))
  }
  if (!rowsMatch(file, rows)) {
    return Result.fail(new PairingFailure({ kind: "rowsDoNotMatch" }))
  }
  const rawLines = prepared.text.split("\n")
  const plays = Arr.zip(checkpoints.success, rows).map(([checkpoint, row]) => {
    const { source, fileLine, record } = checkpoint
    return { ...checkpoint, row,
      original: prepared.originals.get(sourceKey(source))?.row,
      evidence: evidenceFor(prepared, record, row, fileLine.lineNumber,
        offset, source, rawLines[fileLine.lineNumber - 1] ?? Str.empty),
    }
  })
  return Result.succeed({ plays, final: final.success })
}

const collectPlays = (
  prepared: PreparedGame, applied: ReadonlyArray<ExportRow>,
  lines: ReadonlyArray<FileRecord>,
): Result.Result<Array<PlayCheckpoint>, PairingFailure> => {
  const plays: Array<PlayCheckpoint> = Arr.empty()
  const indexed = new Map(applied.map((item) => [sourceKey(item.row.event), item]))
  let previousPitch: ExportRow | undefined
  for (const [index, record] of prepared.export.projection.records.entries()) {
    if (!Predicate.isTagged(record, ExportRecordKind.enums.Play)) continue
    const sourceRows = record.sources.flatMap((source) => {
      const item = indexed.get(sourceKey(source))
      return item === undefined ? Arr.empty() : [item]
    })
    if (sourceRows.length !== record.sources.length) {
      return Result.fail(new PairingFailure({
        kind: "exportSourceNotApplied", recordIndex: index,
      }))
    }
    const heldPitch = sourceRows.filter(isPitch).at(-1)
    previousPitch = heldPitch ?? previousPitch
    const fileLine = lines[index]
    if (fileLine === undefined) return Result.fail(new PairingFailure({
      kind: "exportLineMissing", recordIndex: index,
    }))
    if (!matchedPlay(fileLine)) continue
    const play = sourceRows.at(-1)
    const source = record.sources.at(-1)
    if (play === undefined || source === undefined ||
      (!Predicate.isTagged(play.input, kinds.BatterPlay) &&
        !Predicate.isTagged(play.input, kinds.RunnerPlay))) {
      return Result.fail(new PairingFailure({
        kind: "exportPlaySourceInvalid", recordIndex: index,
      }))
    }
    if (Option.isNone(record.play)) return Result.fail(new PairingFailure({
      kind: "exportPlayMissing", recordIndex: index,
    }))
    if ((prepared.originalLines.length > 0 || prepared.originals.size > 0) &&
      !prepared.originals.has(sourceKey(source))) {
      return Result.fail(new PairingFailure({
        kind: "originalPlayMissing", recordIndex: index,
      }))
    }
    const lastPitch = Predicate.isTagged(play.input, kinds.RunnerPlay)
      ? heldPitch : previousPitch
    plays.push({
      record, applied: play, heldPitch, source, fileLine,
      count: checkpoint(record, play, lastPitch),
    })
    if (endsAppearance(play)) previousPitch = undefined
  }
  return Result.succeed(plays)
}
