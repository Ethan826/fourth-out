import { Array as Arr, HashMap, Option, Predicate, Record as Rec, Result,
  String as Str } from "effect"
import { constant } from "effect/Function"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { CallReason, Half, Team } from "../../src/domain/game.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import type { GameState } from "../../src/domain/state.ts"
import { statusAfterPlay } from "../../src/features/game-ending.ts"
import { outsPerHalf } from "../../src/features/resolve.ts"
import { finalFields, firstDifference } from "./compare.ts"
import type { FileRecord, Row } from "./input.ts"
import { applyPitches, applyPlay, applyStepEvent, checkStep, stopStep,
  type CheckStep, type PitchCursor } from "./play.ts"
import { recordEvents } from "./records.ts"
import { foldReplay, type Replay } from "./replay.ts"
import { emptyTally, increment, type Tally } from "./tally.ts"

/** Game conclusion before or after the final fold attempt. */
export interface GameConclusion {
  /** Incremental replay and its folded game, when available. */
  readonly replay: Replay
  /** Report category, including a first problem when present. */
  readonly kind: string
  /** Whole-game readings, skips, inferences and refusals. */
  readonly tally: Tally
}

const firstPlacedRunnerYear = 2020
const regulationInnings = 9
const eventField = 6
const pitchField = 5
const inningField = 1
const scoreFields = 2

/** Checks one file record and attaches the original to a successful play. */
export const checkRecord = (
  record: FileRecord, row: Row | undefined, year: number,
  replay: Replay, cursor: PitchCursor,
): CheckStep => {
  const { fields } = record
  const kind = field(fields, 0)
  const reading = increment(emptyTally, `read:${kind}`)
  const current = checkStep(replay, cursor, reading)
  if (row !== undefined) return checkMatched(current, record, row, year)
  if (kind === "play") return checkNoPlay(current, fields, year)
  const events = recordEvents(fields, replay.state)
  if (Result.isFailure(events)) {
    return stopStep(current, `recordNotRead:${events.failure.detail}`)
  }
  const tally = kind === "radj" ?
    countAdjustment(current.tally, events.success) : current.tally
  return Arr.reduce(events.success, { ...current, tally }, applyRemaining)
}

/** Compares final fields and infers a called game if the last row needs it. */
export const finishGame = (
  current: CheckStep, row: Row | undefined,
): GameConclusion => {
  if (row === undefined) return { ...current, kind: "rowsDoNotMatch" }
  const score = firstDifference(Arr.take(finalFields(current.replay.state, row),
    scoreFields))
  if (score !== undefined) return { ...current, kind: `differs:${score.field}` }
  const ended = inferEnding(current, row)
  if (Option.isSome(ended.problem)) {
    return { ...ended, kind: ended.problem.value.kind }
  }
  const difference = firstDifference(finalFields(ended.replay.state, row))
  if (difference !== undefined) {
    return { ...ended, kind: `differs:${difference.field}` }
  }
  return { ...ended, kind: agreement(ended.tally) }
}

/** A refused fold adds a reading and replaces only an agreement. */
export const foldCheckedGame = (current: GameConclusion): GameConclusion => {
  const { replay, refusal } = foldReplay(current.replay)
  if (Option.isNone(refusal)) return { ...current, replay }
  const { detail } = refusal.value
  const kind = Str.startsWith(current.kind, "agrees") ?
    `stepRefused:${detail}` : current.kind
  return { kind, tally: increment(current.tally, `fold:${detail}`), replay }
}

const field = (fields: ReadonlyArray<string>, index: number) =>
  Option.getOrElse(Arr.get(fields, index), constant(Str.empty))

const checkMatched = (
  current: CheckStep, record: FileRecord, row: Row, year: number,
): CheckStep => {
  const name = `read:eventCode:${String(row.EVENT_CD)}`
  const code = increment(current.tally, name)
  const tally = row.RUN2_AUTO_FL === "T" ?
    increment(code, "read:automaticRunner") : code
  if (placedTooSoon(year, Number(row.INN_CT))) {
    return stopStep({ ...current, tally }, "noPlacedRunnerBefore2020")
  }
  const played = applyPlay(current.replay, current.cursor, row,
    field(record.fields, eventField), tally)
  if (Option.isSome(played.problem)) return played
  const { replay } = played
  const originals = HashMap.set(replay.originals, Arr.length(replay.events) - 1,
    { record, row })
  return { ...played, replay: { ...replay, originals } }
}

const checkNoPlay = (
  current: CheckStep, fields: ReadonlyArray<string>, year: number,
): CheckStep => {
  const tally = increment(current.tally, "read:NP")
  if (placedTooSoon(year, Number(field(fields, inningField)))) {
    return stopStep({ ...current, tally }, "noPlacedRunnerBefore2020")
  }
  return applyPitches(current.replay, current.cursor, field(fields, pitchField),
    undefined, tally)
}

const placedTooSoon = (year: number, inning: number) =>
  year < firstPlacedRunnerYear && inning > regulationInnings

const countAdjustment = (tally: Tally, events: ReadonlyArray<GameEvent>) =>
  increment(tally, Arr.isReadonlyArrayEmpty(events) ? "radjMatchesPlacement" :
    "radjPitcherAlternative")

const applyRemaining = (current: CheckStep, event: GameEvent) =>
  Option.isSome(current.problem) ? current : applyStepEvent(current, event)

const agreement = (tally: Tally) =>
  Option.getOrElse(Rec.get(tally, "crossingOrder"), constant(0)) > 0 ?
    "agreesWithInferredOrder" : "agrees"

const inferEnding = (current: CheckStep, row: Row): CheckStep => {
  const { state } = current.replay
  if (row.GAME_END_FL !== "T" ||
    !Predicate.isTagged(state.status, GameStatusTag.enums.InProgress) ||
    !shortOfRegulation(state, row)) return current
  return applyStepEvent({
    ...current, tally: increment(current.tally, "inferredGameCalled"),
  }, { _tag: GameEventKind.enums.GameCalled, reason: CallReason.enums.Other })
}

/**
 * Ask the ending rule whether a completed top half with a home lead could
 * end the game in the last row's inning. This state is never replayed.
 */
const shortOfRegulation = (state: GameState, row: Row): boolean =>
  Predicate.isTagged(statusAfterPlay({
    ...state, inning: Number(row.INN_CT), half: Half.enums.Top,
    outs: outsPerHalf,
    score: { [Team.enums.HomeTeam]: 1, [Team.enums.VisitingTeam]: 0 },
  }), GameStatusTag.enums.InProgress)
