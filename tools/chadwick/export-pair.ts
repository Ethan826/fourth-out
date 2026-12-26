import { Array as Arr, Data, Iterable, Number as Num, Option, Predicate,
  Record as Rec, Result, String as Str } from "effect"
import { constant } from "effect/Function"
import type { EventRef } from "../../src/domain/effective.ts"
import type { KnownCount } from "../../src/domain/pitch.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { ExportRecordKind, type PlayRecord } from "../../src/domain/export.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { ballsForWalk } from "../../src/features/count.ts"
import type { ExportRow } from "../../src/features/export-cursor.ts"
import { replay, currentState, type Replay } from "../../src/features/replay.ts"
import { matchedPlay, readGames, rowsMatch, type FileRecord, type GameRecords,
  type Row } from "./input.ts"
import { sourceKey, type PairedGame, type PairedPlay,
  type PreparedGame } from "./export-types.ts"

/** A round-trip pairing failure and, where known, its record location. */
export class PairingFailure extends Data.TaggedError("PairingFailure")<{
  /** The named failure kind. */
  readonly kind: string
  /** Zero-based projected record index, absent for game-level failures. */
  readonly recordIndex?: number
}> {}

type Line = typeof PlayRecord.Type
type Replayed = Extract<Replay, { _tag: typeof ReplayResult.enums.Replayed }>
type EffectiveEvent = PreparedGame["game"]["events"][number]
type ReplayRow = Replayed["rows"][number]
type ProjectedRecord = PreparedGame["export"]["projection"]["records"][number]
type PlayCheckpoint = Omit<PairedPlay, "row" | "evidence" | "original"> & {
  readonly source: EventRef
  readonly fileLine: FileRecord
}
type Collected = Result.Result<CollectStep, PairingFailure>
interface IndexedRecord {
  readonly record: ProjectedRecord
  readonly index: number
}
interface CollectStep {
  readonly previousPitch: Option.Option<ExportRow>
  readonly play: Option.Option<PlayCheckpoint>
}
interface MatchedLine {
  readonly record: Line
  readonly fileLine: FileRecord
  readonly heldPitch: Option.Option<ExportRow>
  readonly previousPitch: Option.Option<ExportRow>
}

const kinds = GameEventKind.enums
const emptyStep: CollectStep = {
  previousPitch: Option.none(), play: Option.none(),
}
const emptyText = constant(Str.empty)

/** Match exported non-NP lines to consecutive rows, retaining exact sources. */
export const pairPlays = (
  prepared: PreparedGame, rows: ReadonlyArray<Row>,
  offset = Num.ReducerSum.initialValue,
): Result.Result<PairedGame, PairingFailure> => {
  const file = Arr.head(readGames(prepared.text))
  if (Option.isNone(file)) return gameFailure("exportedGameNotRead")
  const played = replay(prepared.game)
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return gameFailure("exportReplayRefused")
  }
  const final = currentState(played)
  if (Result.isFailure(final)) return gameFailure("exportCurrentStateRefused")
  const checkpoints = collectPlays(prepared, appliedRows(prepared, played),
    file.value.records)
  const makeGame = (plays: ReadonlyArray<PlayCheckpoint>) =>
    Result.map(pairRows(prepared, file.value, rows, plays, offset),
      (plays): PairedGame => ({ plays, final: final.success }))
  return Result.flatMap(checkpoints, makeGame)
}

const appliedRows = (prepared: PreparedGame, played: Replayed) => {
  const events = prepared.game.events
  const applied = ([{ event }, row]: [EffectiveEvent, ReplayRow]) =>
    Predicate.isTagged(row, ReplayOutcome.enums.Applied) ?
      Option.some({ input: event, row }) : Option.none()
  return Arr.getSomes(Arr.map(Arr.zip(events, played.rows), applied))
}

const pairRows = (
  prepared: PreparedGame, file: GameRecords, rows: ReadonlyArray<Row>,
  checkpoints: ReadonlyArray<PlayCheckpoint>, offset: number,
) => {
  const matched = Arr.filter(file.records, matchedPlay)
  if (Arr.length(checkpoints) !== Arr.length(matched)) {
    return gameFailure("exportPlayRecordMissing")
  }
  if (!rowsMatch(file, rows)) return gameFailure("rowsDoNotMatch")
  const rawLines = Str.split(prepared.text, "\n")
  const pair = (checkpoint: PlayCheckpoint, row: Row): PairedPlay => {
    const { source, fileLine, record } = checkpoint
    const original = prepared.originals.get(sourceKey(source))
    const raw = Arr.get(rawLines, fileLine.lineNumber - 1)
    const text = Option.getOrElse(raw, emptyText)
    return { ...checkpoint, row, original: original?.row,
      evidence: evidenceFor(prepared, record, row, fileLine.lineNumber,
        offset, text, original),
    }
  }
  return Result.succeed(Arr.zipWith(checkpoints, rows, pair))
}

const evidenceFor = (
  prepared: PreparedGame, line: Line, row: Row, lineNumber: number,
  offset: number, text: string,
  original: ReturnType<PreparedGame["originals"]["get"]>,
) => ({
  game: prepared.id, exportedEventId: row.EVENT_ID ?? Str.empty,
  exportedLineNumber: lineNumber + offset, exportedLine: text,
  sources: line.sources,
  ...(Predicate.isUndefined(original) ? Rec.empty() : {
    originalEventId: original.row.EVENT_ID ?? Str.empty,
    originalLineNumber: original.record.lineNumber,
    originalLine: Option.getOrElse(
      Arr.get(prepared.originalLines, original.record.lineNumber - 1),
      emptyText),
  }),
})

const indexEntry = (item: ExportRow): readonly [string, ExportRow] =>
  [sourceKey(item.row.event), item]
const stepPlay = ({ play }: CollectStep) => play
const collectedPlays = (steps: ReadonlyArray<CollectStep>) =>
  Arr.getSomes(Arr.map(steps, stepPlay))

const collectPlays = (
  prepared: PreparedGame, applied: ReadonlyArray<ExportRow>,
  lines: ReadonlyArray<FileRecord>,
): Result.Result<Array<PlayCheckpoint>, PairingFailure> => {
  const indexed = new Map(Arr.map(applied, indexEntry))
  const records = prepared.export.projection.records
  const step = (prior: Collected, { record, index }: IndexedRecord) => {
    if (Result.isFailure(prior)) return prior
    const previous = prior.success.previousPitch
    return Predicate.isTagged(record, ExportRecordKind.enums.Play) ?
      collectRecord(prepared, indexed, lines, record, index, previous) :
      Result.succeed({ ...emptyStep, previousPitch: previous })
  }
  const states = Iterable.scan(Iterable.map(records, withIndex),
    Result.succeed<CollectStep>(emptyStep), step)
  return Result.map(Result.all(Iterable.drop(states, 1)), collectedPlays)
}

const withIndex = (record: ProjectedRecord, index: number): IndexedRecord =>
  ({ record, index })

/** An unmatched line can write the last pitch for a later paired play. */
const collectRecord = (
  prepared: PreparedGame, indexed: ReadonlyMap<string, ExportRow>,
  lines: ReadonlyArray<FileRecord>, record: Line, index: number,
  previous: Option.Option<ExportRow>,
): Collected => {
  const lookup = (source: EventRef) =>
    Option.fromUndefinedOr(indexed.get(sourceKey(source)))
  const sources = Arr.getSomes(Arr.map(record.sources, lookup))
  if (Arr.length(sources) !== Arr.length(record.sources)) {
    return recordFailure("exportSourceNotApplied", index)
  }
  const heldPitch = Arr.findLast(sources, isPitch)
  const previousPitch = Option.orElse(heldPitch, constant(previous))
  const fileLine = Arr.get(lines, index)
  if (Option.isNone(fileLine)) return recordFailure("exportLineMissing", index)
  if (!matchedPlay(fileLine.value)) {
    return Result.succeed({ previousPitch, play: Option.none() })
  }
  const context = { record, fileLine: fileLine.value, heldPitch, previousPitch }
  return collectMatched(prepared, context, Arr.last(sources), index)
}

const collectMatched = (
  prepared: PreparedGame, line: MatchedLine,
  applied: Option.Option<ExportRow>, index: number,
): Collected => {
  const { record } = line
  const source = Arr.last(record.sources)
  if (Option.isNone(applied) || Option.isNone(source) ||
    !isPlay(applied.value)) {
    return recordFailure("exportPlaySourceInvalid", index)
  }
  if (Option.isNone(record.play)) {
    return recordFailure("exportPlayMissing", index)
  }
  if (missingOriginal(prepared, source.value)) {
    return recordFailure("originalPlayMissing", index)
  }
  return Result.succeed(pairedStep(line, applied.value, source.value))
}

const missingOriginal = (prepared: PreparedGame, source: EventRef) => {
  const expectsOriginal = Arr.isReadonlyArrayNonEmpty(prepared.originalLines) ||
    prepared.originals.size > 0
  return expectsOriginal && !prepared.originals.has(sourceKey(source))
}

/** Only a batter play may use a pitch written on an earlier line. */
const pairedStep = (
  { record, fileLine, heldPitch, previousPitch }: MatchedLine,
  applied: ExportRow, source: EventRef,
): CollectStep => {
  const lastPitch = Predicate.isTagged(applied.input, kinds.RunnerPlay) ?
    heldPitch : previousPitch
  const play = { record, applied, heldPitch: Option.getOrUndefined(heldPitch),
    source, fileLine, count: checkpoint(record, applied, lastPitch) }
  return { play: Option.some(play),
    previousPitch: endsAppearance(applied) ? Option.none() : previousPitch }
}

const endsAppearance = ({ input, row }: ExportRow) =>
  row.before.half !== row.after.half ||
  row.before.inning !== row.after.inning ||
  (Predicate.isTagged(input, kinds.BatterPlay) &&
    input.result !== BatterResult.enums.FoulFlyError)

const isPitch = ({ input }: ExportRow) => Predicate.isTagged(input, kinds.Pitch)
const isPlay = ({ input }: ExportRow) =>
  Predicate.isTagged(input, kinds.BatterPlay) ||
  Predicate.isTagged(input, kinds.RunnerPlay)

/** Count checkpoint derived from replay, including earlier NP lines. */
const checkpoint = (
  line: Line, play: ExportRow, lastPitch: Option.Option<ExportRow>,
) => {
  const current = play.row.before.plateAppearance.count
  if (Predicate.isTagged(play.input, kinds.BatterPlay) &&
    play.input.result === BatterResult.enums.IntentionalWalkSignaled) {
    const prior = (known: KnownCount) =>
      ({ ...known, balls: ballsForWalk - 1 })
    return Option.map(current, prior)
  }
  return Arr.some(line.pitches, isWrittenPitch) ?
    Option.match(lastPitch, { onSome: pitchCount, onNone: constant(current) }) :
    current
}

const pitchCount = ({ row }: ExportRow) => row.before.plateAppearance.count
const isWrittenPitch = (pitch: Line["pitches"][number]) =>
  Predicate.isTagged(pitch, kinds.Pitch)
const gameFailure = (kind: string) => Result.fail(new PairingFailure({ kind }))
const recordFailure = (kind: string, recordIndex: number) =>
  Result.fail(new PairingFailure({ kind, recordIndex }))
