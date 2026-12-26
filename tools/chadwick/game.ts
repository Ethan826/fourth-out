import { Predicate, Record as Rec, Result, String as Str } from "effect"
import { isCreditCount, type CreditExamples } from "./credit-check.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { CallReason, Half, Team } from "../../src/domain/game.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import type { GameState } from "../../src/domain/state.ts"
import { statusAfterPlay } from "../../src/features/game-ending.ts"
import { outsPerHalf } from "../../src/features/resolve.ts"
import { finalFields, firstDifference } from "./compare.ts"
import { type FileRecord, type GameRecords, type Row, matchingIndex,
  matchedPlay } from "./input.ts"
import { applyPitches, applyPlay, type PitchCursor } from "./play.ts"
import { addCounts, count, type Counts } from "./problem.ts"
import { recordEvents, setupOf } from "./records.ts"
import { beginReplay, type Replay } from "./replay.ts"
import { gameResult, type GameResult } from "./result.ts"

const textReadings = new Set([
  "read:advanceOut", "read:mainOut", "read:outOrder", "read:batterOutOrder",
  "read:alongsideOutOrder", "read:POCSOut", "read:advanceError",
  "read:interference", "read:advance:WP", "read:advance:PB",
  "read:advanceCause:WP", "read:advanceCause:PB",
])

/** Checks one game and retains its first result. */
export const checkGame = (
  game: GameRecords, rows: ReadonlyArray<Row>, year: number,
  observe?: (replay: Replay) => void,
): GameResult => {
  const counts: Counts = {}
  for (const { fields } of game.records) {
    const kind = fields[0] ?? ""
    if (["version", "data", "badj", "padj"].includes(kind)) {
      count(counts, "skip:" + kind)
    }
    if (kind === "info") {
      const key = fields[1] ?? ""
      count(counts, (["visteam", "hometeam", "usedh"].includes(key) ?
        "read:info:" : "skip:info:") + key)
    }
  }
  if (game.id === "") {
    return gameResult(game.id, "recordNotRead:gameId", counts, rows.length,
      game.records[0])
  }
  const mismatch = matchingIndex(game, rows)
  if (mismatch !== undefined) {
    const record = game.records.filter(matchedPlay)[mismatch]
    const row = rows[mismatch]
    const result = gameResult(game.id, "rowsDoNotMatch", counts, rows.length,
      record, row)
    return { ...result, eventId: row === undefined ? mismatch + 1 :
      result.eventId }
  }
  const setup = setupOf(game)
  if (Result.isFailure(setup)) {
    return gameResult(game.id, "recordNotRead:" + setup.failure.detail,
      counts, rows.length, game.records[0])
  }
  const started = beginReplay(game.id, setup.success)
  if (Result.isFailure(started)) {
    return gameResult(game.id, "stepRefused:" + started.failure.detail,
      counts, rows.length, game.records[0])
  }
  const result = checkRecords(game, rows, year, counts, started.success)
  observe?.(started.success)
  return result
}

const checkRecords = (
  game: GameRecords, rows: ReadonlyArray<Row>, year: number,
  counts: Counts, replay: Replay,
): GameResult => {
  const creditExamples: CreditExamples = Rec.empty()
  const cursor: PitchCursor = { sequence: Str.empty, creditExamples }
  const uses: Array<string> = []
  let index = 0
  let lastRecord: FileRecord | undefined
  for (const record of game.records) {
    const row = matchedPlay(record) ? rows[index++] : undefined
    const readings: Counts = {}
    const kind = checkRecord(record, row, year, replay, cursor, readings)
    addCounts(counts, readings)
    if (row !== undefined) {
      const detail = Object.entries(readings)
        .filter(([name]) => !isCreditCount(name) &&
          (!name.startsWith("read:") || textReadings.has(name)))
        .map(([name, amount]) => name + "=" + String(amount)).join(", ")
      if (detail !== "") uses.push(String(row.EVENT_ID) + "/" +
        String(record.lineNumber) + " " + detail)
    }
    if (row !== undefined) lastRecord = record
    if (kind !== undefined) {
      count(counts, kind)
      return gameResult(game.id, foldedKind(replay, kind, counts), counts,
        rows.length - index, record, row ?? rows[index],
        cursor.mismatchState ?? replay.state, uses, cursor.creditExamples)
    }
  }
  const last = rows.at(-1)
  const kind = finish(replay, last, counts)
  return gameResult(game.id, foldedKind(replay, kind, counts), counts, 0,
    lastRecord, last, replay.state, uses, cursor.creditExamples)
}

/** Folds once after the last applied event, retaining the first result. */
const foldedKind = (replay: Replay, kind: string, counts: Counts): string => {
  const folded = replay.fold()
  if (Result.isSuccess(folded)) return kind
  count(counts, "fold:" + folded.failure.detail)
  return kind.startsWith("agrees") ? "stepRefused:" + folded.failure.detail :
    kind
}

const checkRecord = (
  record: FileRecord, row: Row | undefined, year: number,
  replay: Replay, cursor: PitchCursor, counts: Counts,
): string | undefined => {
  const fields = record.fields
  const kind = fields[0] ?? ""
  count(counts, "read:" + kind)
  if (row !== undefined) {
    count(counts, "read:eventCode:" + String(row.EVENT_CD))
    if (row.RUN2_AUTO_FL === "T") count(counts, "read:automaticRunner")
    if (year < 2020 && Number(row.INN_CT) > 9) {
      return "noPlacedRunnerBefore2020"
    }
    const problem = applyPlay(replay, cursor, row, fields[6] ?? "", counts)
    if (problem === undefined) {
      replay.originals.set(replay.events.length - 1, { record, row })
    }
    return problem
  }
  if (kind === "play") {
    count(counts, "read:NP")
    if (year < 2020 && Number(fields[1]) > 9) {
      return "noPlacedRunnerBefore2020"
    }
    return applyPitches(replay, cursor, fields[5] ?? "", undefined, counts)
  }
  const events = recordEvents(fields, replay.state)
  if (Result.isFailure(events)) return "recordNotRead:" + events.failure.detail
  if (kind === "radj") count(counts, events.success.length === 0 ?
    "radjMatchesPlacement" : "radjPitcherAlternative")
  for (const event of events.success) {
    const applied = replay.apply(event)
    if (Result.isFailure(applied)) {
      return "stepRefused:" + applied.failure.detail
    }
  }
  return undefined
}

const finish = (replay: Replay, row: Row | undefined, counts: Counts) => {
  if (row === undefined) return "rowsDoNotMatch"
  const scoreDifference = firstDifference(finalFields(replay.state, row)
    .slice(0, 2))
  if (scoreDifference !== undefined) return "differs:" + scoreDifference.field
  if (row.GAME_END_FL === "T" && Predicate.isTagged(replay.state.status,
    GameStatusTag.enums.InProgress) && shortOfRegulation(replay.state, row)) {
    count(counts, "inferredGameCalled")
    const ended = replay.apply({ _tag: GameEventKind.enums.GameCalled,
      reason: CallReason.enums.Other })
    if (Result.isFailure(ended)) return "stepRefused:" + ended.failure.detail
  }
  const difference = firstDifference(finalFields(replay.state, row))
  if (difference !== undefined) return "differs:" + difference.field
  return (counts.crossingOrder ?? 0) > 0 ? "agreesWithInferredOrder" : "agrees"
}

/**
 * Ask the step's ending rule whether a completed top half with a home lead
 * could end the game in the last row's inning. The row's inning was already
 * compared before the play. The hypothetical state is never replayed.
 */
const shortOfRegulation = (state: GameState, row: Row): boolean =>
  Predicate.isTagged(statusAfterPlay({
    ...state, inning: Number(row.INN_CT), half: Half.enums.Top,
    outs: outsPerHalf,
    score: { [Team.enums.HomeTeam]: 1, [Team.enums.VisitingTeam]: 0 },
  }), GameStatusTag.enums.InProgress)
