import { Array as Arr, Iterable, Option, Predicate, Record as Rec, Result,
  String as Str } from "effect"
import { constant } from "effect/Function"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import type { GameState } from "../../src/domain/state.ts"
import { beforeFields, countFields, firstDifference } from "./compare.ts"
import { addCreditExamples, type CreditExamples } from "./credit-check.ts"
import type { Row } from "./input.ts"
import { newPitches } from "./pitches.ts"
import type { Untranslated } from "./problem.ts"
import { applyEvent, previewEvent, type Replay } from "./replay.ts"
import { emptyTally, increment, tallySum, type Tally } from "./tally.ts"
import { batterResult, isRunnerRow, translate } from "./translate.ts"

/** Replay cursor for the growing pitch sequence of an open appearance. */
export interface PitchCursor {
  /** Bounded credit evidence, if the caller is collecting it. */
  readonly creditExamples?: CreditExamples
  /** Most recent nonempty cumulative pitch string, or empty at a new PA. */
  readonly sequence: string
  /** State immediately before the most recent pitch, if available. */
  readonly beforeLastPitch?: GameState
  /** State immediately after the most recent pitch, if available. */
  readonly afterLastPitch?: GameState
}

/** The first refusal or difference and its comparison state. */
export interface CheckProblem {
  /** Report category with the detail of the refusal or difference. */
  readonly kind: string
  /** Count checkpoint for a count difference, current state otherwise. */
  readonly state: GameState
}

/** Progress through a play or record, including progress before a problem. */
export interface CheckStep {
  /** Replay containing the events successfully applied so far. */
  readonly replay: Replay
  /** Pitch text, checkpoints and credit evidence after the step. */
  readonly cursor: PitchCursor
  /** Readings recorded by the step so far. */
  readonly tally: Tally
  /** First problem, absent if the step succeeded. */
  readonly problem: Option.Option<CheckProblem>
}

interface CountCheck {
  readonly row: Row
  readonly checkpoint: number
}

const noNewPitch = -1
const ballsForWalk = 4
const isPitch = Predicate.isTagged(GameEventKind.enums.Pitch)

/** Starts a step before any readings or comparisons. */
export const checkStep = (
  replay: Replay, cursor: PitchCursor, tally: Tally = emptyTally,
): CheckStep => ({ replay, cursor, tally, problem: Option.none() })

/** Sets the report problem while retaining the step's applied events. */
export const stopStep = (
  current: CheckStep, kind: string, state = current.replay.state,
): CheckStep => ({ ...current, problem: Option.some({ kind, state }) })

/** Applies one event and retains prior progress on refusal. */
export const applyStepEvent = (
  current: CheckStep, event: GameEvent,
): CheckStep => {
  const accept = (replay: Replay) => ({ ...current, replay })
  const refuse = ({ detail }: Untranslated) =>
    stopStep(current, `stepRefused:${detail}`)
  return Result.match(applyEvent(current.replay, event), {
    onSuccess: accept, onFailure: refuse,
  })
}

/** Applies additional pitches, comparing a terminal count at its checkpoint. */
export const applyPitches = (
  replay: Replay, cursor: PitchCursor, sequence: string, row?: Row,
  tally: Tally = emptyTally,
): CheckStep => {
  const normalized = Str.replaceAll(sequence, ".", Str.empty)
  const previous = Str.replaceAll(cursor.sequence, ".", Str.empty)
  const decoded = newPitches(cursor.sequence, sequence)
  const decodedTally = tallySum.combine(tally, decoded.tally)
  const initial = checkStep(replay, cursor, decodedTally)
  if (Result.isFailure(decoded.value)) {
    return stopStep(initial, `rowNotTranslated:${decoded.value.failure.detail}`)
  }
  const events = decoded.value.success
  const reading = pitchReadings(initial.tally, normalized, previous)
  const check = countCheck(row, events)
  const stepped = Arr.reduce(events, { ...initial, tally: reading },
    applyPitchAt(check))
  if (Option.isSome(stepped.problem)) return stepped
  const compared = compareEndCount(stepped, check, Arr.length(events))
  return finishPitches(compared, normalized, row)
}

/** Checks one matched row and applies the corresponding play. */
export const applyPlay = (
  replay: Replay, cursor: PitchCursor, row: Row, text: string,
  tally: Tally = emptyTally,
): CheckStep => {
  const initial = checkStep(replay, cursor, tally)
  const difference = firstDifference(beforeFields(replay.state, row))
  if (difference !== undefined) {
    return stopStep(initial, `differs:${difference.field}`)
  }
  const signaled = batterResult(row, text) ===
    BatterResult.enums.IntentionalWalkSignaled
  const sequence = row.PITCH_SEQ_TX ?? Str.empty
  const digit = Option.map(Rec.get(row, "COUNT_TX"), firstDigit)
  const award = ballsForWalk - Number(Option.getOrUndefined(digit))
  if (signaled && !validSignal(sequence, award)) {
    return stopStep(initial, "rowNotTranslated:intentionalWalkSignal")
  }
  const pitches = signaled ? Str.slice(sequence, 0, -award) : sequence
  const readings = signaled ? increment(tally, "intentionalWalkSignal") : tally
  const stepped = applyPitches(replay, cursor, pitches, row, readings)
  if (Option.isSome(stepped.problem)) return stepped
  return completePlay(stepped, row, text)
}

const validSignal = (sequence: string, award: number) =>
  Number.isInteger(award) && award >= 1 &&
  Str.endsWith(sequence, Str.repeat("V", award))

const firstDigit = (text: string) => Str.slice(text, 0, 1)

/** Count the entire decoded extension before attempting any of its events. */
const pitchReadings = (tally: Tally, sequence: string, previous: string) => {
  if (Str.isEmpty(sequence)) return increment(tally, "read:emptyPitches")
  if (sequence === previous) return increment(tally, "read:repeatedPitches")
  const countItem = (current: Tally, character: string) =>
    increment(current, `read:pitchItem:${character}`)
  return Iterable.reduce(Str.slice(sequence, Str.length(previous)),
    increment(tally, "read:pitchExtension"), countItem)
}

/** Intentional walk signals use the count after all actual pitches. */
const countCheck = (
  row: Row | undefined, events: ReadonlyArray<GameEvent>,
): Option.Option<CountCheck> => {
  if (row === undefined) return Option.none()
  const terminal = batterResult(row, row.EVENT_TX ?? Str.empty)
  if (terminal === undefined) return Option.none()
  const checkpoint = terminal === BatterResult.enums.IntentionalWalkSignaled ?
    Arr.length(events) :
    Option.getOrElse(Arr.findLastIndex(events, isPitch), constant(noNewPitch))
  return Option.some({ row, checkpoint })
}

const applyPitchAt = (check: Option.Option<CountCheck>) =>
  (current: CheckStep, event: GameEvent, index: number): CheckStep => {
    if (Option.isSome(current.problem)) return current
    const { replay, cursor } = current
    if (Option.isSome(check) && check.value.checkpoint === index) {
      const compared = compareCount(current, check.value.row, replay.state)
      if (Option.isSome(compared.problem)) return compared
    }
    if (!isPitch(event)) return applyStepEvent(current, event)
    const before = { ...cursor, beforeLastPitch: replay.state }
    const applied = applyStepEvent({ ...current, cursor: before }, event)
    if (Option.isSome(applied.problem)) return applied
    return { ...applied, cursor: { ...before,
      afterLastPitch: applied.replay.state } }
  }

/** A repeated sequence compares before the earlier line's last pitch. */
const compareEndCount = (
  current: CheckStep, check: Option.Option<CountCheck>, length: number,
): CheckStep => {
  if (Option.isNone(check)) return current
  const { checkpoint, row } = check.value
  if (checkpoint === length) {
    return compareCount(current, row, current.replay.state)
  }
  if (checkpoint !== noNewPitch) return current
  const state = current.cursor.beforeLastPitch ?? current.replay.state
  return compareCount(current, row, state)
}

const compareCount = (current: CheckStep, row: Row, state: GameState) =>
  firstDifference(countFields(state, row)) === undefined ? current :
    stopStep(current, "differs:count", state)

const finishPitches = (
  current: CheckStep, normalized: string, row: Row | undefined,
): CheckStep => {
  if (Option.isSome(current.problem)) return current
  const { cursor, tally } = current
  const readings = row !== undefined && isRunnerRow(row) ?
    increment(tally, runnerCountName(cursor, row)) : tally
  return { ...current, tally: readings, cursor: Str.isEmpty(normalized) ?
    cursor : { ...cursor, sequence: normalized } }
}

const matchesCount = (state: GameState | undefined, row: Row) => {
  if (state === undefined) return false
  const fields = countFields(state, row)
  return Arr.isReadonlyArrayNonEmpty(fields) &&
    firstDifference(fields) === undefined
}

/** Classify the stated runner count against both observed pitch checkpoints. */
const runnerCountName = (cursor: PitchCursor, row: Row) => {
  const before = matchesCount(cursor.beforeLastPitch, row)
  const after = matchesCount(cursor.afterLastPitch, row)
  const timing = before ? (after ? "both" : "before") :
    (after ? "after" : "neither")
  return `read:runnerCount:${timing}`
}

const completePlay = (
  current: CheckStep, row: Row, text: string,
): CheckStep => {
  const { replay, cursor } = current
  const preview = (event: GameEvent) => previewEvent(replay, event)
  const { value, tally, examples } = translate(row, text,
    replay.state.plateAppearance.afterPitch, preview)
  const creditExamples = cursor.creditExamples
  const read = { ...current, tally: tallySum.combine(current.tally, tally),
    cursor: creditExamples === undefined ? cursor : { ...cursor,
      creditExamples: addCreditExamples(creditExamples, examples) } }
  if (Result.isFailure(value)) {
    return stopStep(read, `rowNotTranslated:${value.failure.detail}`)
  }
  const applied = applyStepEvent(read, value.success)
  if (Option.isSome(applied.problem)) return applied
  return closesCursor(value.success, replay.state, applied.replay.state) ?
    { ...applied, cursor: clearCursor(applied.cursor) } : applied
}

const closesCursor = (event: GameEvent, before: GameState, after: GameState) =>
  before.inning !== after.inning || before.half !== after.half ||
  (Predicate.isTagged(event, GameEventKind.enums.BatterPlay) &&
    event.result !== BatterResult.enums.FoulFlyError)

const clearCursor = ({ creditExamples }: PitchCursor): PitchCursor =>
  creditExamples === undefined ? { sequence: Str.empty } :
    { sequence: Str.empty, creditExamples }
