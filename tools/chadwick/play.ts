import { Predicate, Result } from "effect"
import { GameEventKind } from "../../src/domain/events.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import type { GameState } from "../../src/domain/state.ts"
import { beforeFields, countFields, firstDifference } from "./compare.ts"
import { addCreditExamples, type CreditExamples } from "./credit-check.ts"
import type { Row } from "./input.ts"
import { newPitches } from "./pitches.ts"
import { addCounts, count, type Counts } from "./problem.ts"
import type { Replay } from "./replay.ts"
import { batterResult, isRunnerRow, translate } from "./translate.ts"

/** Replay cursor for the growing pitch sequence of an open appearance. */
export interface PitchCursor {
  /** Bounded credit evidence for the current game, when collecting a report. */
  creditExamples?: CreditExamples
  /** Most recent nonempty cumulative pitch string, or empty at a new PA. */
  sequence: string
  /** State immediately before the most recent pitch of this appearance. */
  beforeLastPitch?: GameState
  /** State immediately after the most recent pitch of this appearance. */
  afterLastPitch?: GameState
  /** The state compared at a count difference, if one has occurred. */
  mismatchState?: GameState
}

/** Applies additional pitches, checking the count at the supplied position. */
export const applyPitches = (
  replay: Replay, cursor: PitchCursor, sequence: string, row?: Row,
  counts: Counts = {},
): string | undefined => {
  const normalized = sequence.replaceAll(".", "")
  const previous = cursor.sequence.replaceAll(".", "")
  const { value: result, tally } = newPitches(cursor.sequence, sequence)
  addCounts(counts, tally)
  if (Result.isFailure(result)) {
    return "rowNotTranslated:" + result.failure.detail
  }
  if (normalized === "") count(counts, "read:emptyPitches")
  else if (normalized === previous) count(counts, "read:repeatedPitches")
  else {
    count(counts, "read:pitchExtension")
    for (const character of normalized.slice(previous.length)) {
      count(counts, "read:pitchItem:" + character)
    }
  }
  const events = result.success
  const terminal = row === undefined ? undefined : batterResult(row,
    row.EVENT_TX ?? "")
  const beforeLast = terminal !== undefined &&
    terminal !== BatterResult.enums.IntentionalWalkSignaled
  const checkpoint = beforeLast ? events.map((event) =>
    Predicate.isTagged(event, GameEventKind.enums.Pitch)).lastIndexOf(true) :
    events.length
  for (const [index, event] of events.entries()) {
    if (terminal !== undefined && row !== undefined && index === checkpoint &&
      firstDifference(countFields(replay.state, row)) !== undefined) {
      cursor.mismatchState = replay.state
      return "differs:count"
    }
    if (Predicate.isTagged(event, GameEventKind.enums.Pitch)) {
      cursor.beforeLastPitch = replay.state
    }
    const applied = replay.apply(event)
    if (Result.isFailure(applied)) {
      return "stepRefused:" + applied.failure.detail
    }
    if (Predicate.isTagged(event, GameEventKind.enums.Pitch)) {
      cursor.afterLastPitch = replay.state
    }
  }
  const countState = checkpoint < 0 ?
    cursor.beforeLastPitch ?? replay.state : replay.state
  if (terminal !== undefined && row !== undefined &&
      (checkpoint === events.length || checkpoint < 0) &&
      firstDifference(countFields(countState, row)) !== undefined) {
    cursor.mismatchState = countState
    return "differs:count"
  }
  if (row !== undefined && isRunnerRow(row)) {
    tallyRunnerCount(cursor, row, counts)
  }
  if (normalized !== "") cursor.sequence = normalized
  return undefined
}

const matchesCount = (state: GameState | undefined, row: Row) => {
  if (state === undefined) return false
  const fields = countFields(state, row)
  return fields.length > 0 && firstDifference(fields) === undefined
}

/** R4: classify the stated count against both observed pitch checkpoints. */
const tallyRunnerCount = (cursor: PitchCursor, row: Row, counts: Counts) => {
  const before = matchesCount(cursor.beforeLastPitch, row)
  const after = matchesCount(cursor.afterLastPitch, row)
  const timing = before ? (after ? "both" : "before") :
    (after ? "after" : "neither")
  count(counts, "read:runnerCount:" + timing)
}

/** Checks one matched row and applies the corresponding play. */
export const applyPlay = (
  replay: Replay, cursor: PitchCursor, row: Row, text: string, counts: Counts,
): string | undefined => {
  const difference = firstDifference(beforeFields(replay.state, row))
  if (difference !== undefined) return "differs:" + difference.field
  const signaled = batterResult(row, text) ===
    BatterResult.enums.IntentionalWalkSignaled
  const sequence = row.PITCH_SEQ_TX ?? ""
  const award = 4 - Number(row.COUNT_TX?.slice(0, 1))
  if (signaled && (!Number.isInteger(award) || award < 1 ||
      !sequence.endsWith("V".repeat(award)))) {
    return "rowNotTranslated:intentionalWalkSignal"
  }
  const pitches = signaled ? sequence.slice(0, -award) : sequence
  if (signaled) count(counts, "intentionalWalkSignal")
  const trouble = applyPitches(replay, cursor, pitches, row, counts)
  if (trouble !== undefined) return trouble
  return completePlay(replay, cursor, row, text, counts)
}

const completePlay = (
  replay: Replay, cursor: PitchCursor, row: Row, text: string, counts: Counts,
): string | undefined => {
  const before = replay.state
  const { value: translated, tally, examples } = translate(row, text,
    before.plateAppearance.afterPitch, (event) => replay.preview(event))
  addCounts(counts, tally)
  if (cursor.creditExamples !== undefined) {
    cursor.creditExamples = addCreditExamples(cursor.creditExamples, examples)
  }
  if (Result.isFailure(translated)) {
    return "rowNotTranslated:" + translated.failure.detail
  }
  const event = translated.success
  const applied = replay.apply(event)
  if (Result.isFailure(applied)) return "stepRefused:" + applied.failure.detail
  if (before.inning !== replay.state.inning ||
    before.half !== replay.state.half ||
    (Predicate.isTagged(event, GameEventKind.enums.BatterPlay) &&
      event.result !== BatterResult.enums.FoulFlyError)) {
    cursor.sequence = ""
    delete cursor.beforeLastPitch
    delete cursor.afterLastPitch
  }
  return undefined
}
