import { Array as Arr, Chunk, HashSet, Option, Record as Rec,
  Result, String as Str } from "effect"
import { constant } from "effect/Function"
import { isCreditCount } from "./credit-check.ts"
import { checkRecord, finishGame, foldCheckedGame } from "./game-records.ts"
import { type FileRecord, type GameRecords, type Row, matchingIndex,
  matchedPlay } from "./input.ts"
import { checkStep, type CheckStep } from "./play.ts"
import { setupOf } from "./records.ts"
import { beginReplay, type Replay } from "./replay.ts"
import { gameResult, type GameResult } from "./result.ts"
import { emptyTally, increment, type Tally, totalTallies } from "./tally.ts"

/** A game's result and its final replay when record checking began. */
export interface CheckedGame {
  /** Agreement or first problem, with the counts and evidence. */
  readonly result: GameResult
  /** Replay after the fold attempt, absent for setup or row failures. */
  readonly replay: Option.Option<Replay>
}

interface Walk {
  readonly step: CheckStep
  readonly tallies: Chunk.Chunk<Tally>
  readonly index: number
  readonly lastRecord: Option.Option<FileRecord>
  readonly uses: Chunk.Chunk<string>
}

const textReadings = HashSet.fromIterable([
  "read:advanceOut", "read:mainOut", "read:outOrder", "read:batterOutOrder",
  "read:alongsideOutOrder", "read:POCSOut", "read:advanceError",
  "read:interference", "read:advance:WP", "read:advance:PB",
  "read:advanceCause:WP", "read:advanceCause:PB",
])
const skippedHeaders = HashSet.fromIterable(["version", "data", "badj", "padj"])
const readInfo = HashSet.fromIterable(["visteam", "hometeam", "usedh"])

/** Checks one game, stopping its record walk at the first problem. */
export const checkGame = (
  game: GameRecords, rows: ReadonlyArray<Row>, year: number,
): CheckedGame => {
  const tally = Arr.reduce(game.records, emptyTally, countHeader)
  if (Str.isEmpty(game.id)) {
    return beforeRecords(game, rows, tally, "recordNotRead:gameId")
  }
  const mismatch = matchingIndex(game, rows)
  if (mismatch !== undefined) return mismatched(game, rows, tally, mismatch)
  const setup = setupOf(game)
  if (Result.isFailure(setup)) {
    const kind = `recordNotRead:${setup.failure.detail}`
    return beforeRecords(game, rows, tally, kind)
  }
  const started = beginReplay(game.id, setup.success)
  if (Result.isFailure(started)) {
    const kind = `stepRefused:${started.failure.detail}`
    return beforeRecords(game, rows, tally, kind)
  }
  return checkRecords(game, rows, year, tally, started.success)
}

const countHeader = (tally: Tally, { fields }: FileRecord): Tally => {
  const kind = Option.getOrElse(Arr.head(fields), constant(Str.empty))
  if (HashSet.has(skippedHeaders, kind)) return increment(tally, `skip:${kind}`)
  if (kind !== "info") return tally
  const key = Option.getOrElse(Arr.get(fields, 1), constant(Str.empty))
  const prefix = HashSet.has(readInfo, key) ? "read:info:" : "skip:info:"
  return increment(tally, Str.ReducerConcat.combineAll([prefix, key]))
}

const beforeRecords = (
  game: GameRecords, rows: ReadonlyArray<Row>, tally: Tally, kind: string,
): CheckedGame => ({
  result: gameResult(game.id, kind, tally, Arr.length(rows),
    Option.getOrUndefined(Arr.head(game.records))),
  replay: Option.none(),
})

const mismatched = (
  game: GameRecords, rows: ReadonlyArray<Row>, tally: Tally, index: number,
): CheckedGame => {
  const record = Arr.get(Arr.filter(game.records, matchedPlay), index)
  const row = Option.getOrUndefined(Arr.get(rows, index))
  const result = gameResult(game.id, "rowsDoNotMatch", tally, Arr.length(rows),
    Option.getOrUndefined(record), row)
  return { result: row === undefined ? { ...result, eventId: index + 1 } :
    result, replay: Option.none() }
}

const checkRecords = (
  game: GameRecords, rows: ReadonlyArray<Row>, year: number,
  tally: Tally, replay: Replay,
): CheckedGame => {
  const cursor = { sequence: Str.empty, creditExamples: Rec.empty() }
  const initial: Walk = {
    step: checkStep(replay, cursor),
    tallies: Chunk.of(tally),
    index: 0, lastRecord: Option.none(), uses: Chunk.empty(),
  }
  const walked = Arr.reduce(game.records, initial, walkRecord(rows, year))
  return completeGame(game.id, rows, walked)
}

const walkRecord = (rows: ReadonlyArray<Row>, year: number) =>
  (walk: Walk, record: FileRecord): Walk => {
    if (Option.isSome(walk.step.problem)) return walk
    const matched = matchedPlay(record)
    const row = matched ? Option.getOrUndefined(Arr.get(rows, walk.index)) :
      undefined
    const { replay, cursor } = walk.step
    const checked = checkRecord(record, row, year, replay, cursor)
    return {
      step: checked,
      tallies: Chunk.append(walk.tallies, checked.tally),
      index: matched ? walk.index + 1 : walk.index,
      lastRecord: row !== undefined || Option.isSome(checked.problem) ?
        Option.some(record) : walk.lastRecord,
      uses: row === undefined ? walk.uses :
        appendReading(walk.uses, record, row, checked.tally),
    }
  }

const reportReading = ([name]: [string, number]) =>
  !isCreditCount(name) &&
  (!Str.startsWith(name, "read:") || HashSet.has(textReadings, name))

const readingText = ([name, amount]: [string, number]) =>
  `${name}=${String(amount)}`

const appendReading = (
  uses: Chunk.Chunk<string>, record: FileRecord, row: Row, tally: Tally,
): Chunk.Chunk<string> => {
  const readings = Arr.filter(Rec.toEntries(tally), reportReading)
  if (Arr.isReadonlyArrayEmpty(readings)) return uses
  const detail = Arr.join(Arr.map(readings, readingText), ", ")
  const eventId = String(row.EVENT_ID)
  const line = `${eventId}/${String(record.lineNumber)} ${detail}`
  return Chunk.prepend(uses, line)
}

const completeGame = (
  id: string, rows: ReadonlyArray<Row>, walk: Walk,
): CheckedGame => {
  const { index, lastRecord, uses } = walk
  const step = { ...walk.step, tally: totalTallies(walk.tallies) }
  const problem = Option.getOrUndefined(step.problem)
  const row = Option.getOrUndefined(Arr.get(rows, Math.max(0, index - 1)))
  const record = Option.getOrUndefined(lastRecord)
  const matched = record !== undefined && matchedPlay(record)
  const stated = problem !== undefined && !matched ?
    Option.getOrUndefined(Arr.get(rows, index)) : row
  const finished = problem === undefined ? finishGame(step, stated) :
    { ...step, kind: problem.kind, tally: increment(step.tally, problem.kind) }
  const folded = foldCheckedGame(finished)
  const state = problem?.state ?? finished.replay.state
  return {
    result: gameResult(id, folded.kind, folded.tally, Arr.length(rows) - index,
      record, stated, state, Chunk.toReadonlyArray(Chunk.reverse(uses)),
      step.cursor.creditExamples),
    replay: Option.some(folded.replay),
  }
}
