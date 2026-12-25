import { Array as Arr, Predicate, Result, String as Str } from "effect"
import { decodeGameEvent, GameEventKind, type GameEvent } from
  "../../src/domain/events.ts"
import { BatterResult, PlayMark, RunnerPlayKind,
  RunnerPlayTiming } from "../../src/domain/plays.ts"
import { batterCodes, battedBallCodes, positionCodes, runnerColumns } from
  "./columns.ts"
import { advances, interference, pickoffCaught, pickoffCaughtCode } from
  "./event-text.ts"
import type { Row } from "./input.ts"
import { outcomesFor } from "./outcomes.ts"
import { addCounts, count, type Counts, Untranslated } from "./problem.ts"
import type { CreditExamples } from "./credit-check.ts"
import { translateCauses } from "./advance-causes.ts"
import type { GameState } from "../../src/domain/state.ts"

const batter = BatterResult.enums
const runner = RunnerPlayKind.enums
const groundRuleDoubleCode = "DGR"
const advanceCodes = { wildPitch: "WP", passedBall: "PB" }
const advancePattern = /^[123][-X][123H]/u
const runnerCodes: Readonly<Record<string, string>> = {
  "4": runner.StolenBase, "5": runner.DefensiveIndifference,
  "6": runner.CaughtStealing, "8": runner.Pickoff, "9": runner.WildPitch,
  "10": runner.PassedBall, "11": runner.Balk, "12": runner.OtherAdvance,
}
const marks: Readonly<Record<string, string>> = {
  SH_FL: PlayMark.enums.SacrificeHit, SF_FL: PlayMark.enums.SacrificeFly,
  DP_FL: PlayMark.enums.DoublePlay, TP_FL: PlayMark.enums.TriplePlay,
  GDP_FL: PlayMark.enums.GroundedIntoDoublePlay,
}

/** Whether the row's code names a supported runner play (ruling 5). */
export const isRunnerRow = (row: Row): boolean =>
  runnerCodes[row.EVENT_CD ?? Str.empty] !== undefined

/** Maps a Chadwick batter code and the two approved text readings. */
export const batterResult = (row: Row, text: string) => {
  const result = batterCodes[row.EVENT_CD ?? Str.empty]
  if (result === batter.Double && text.startsWith(groundRuleDoubleCode)) {
    return batter.GroundRuleDouble
  }
  if (result === batter.IntentionalWalk && row.PITCH_SEQ_TX?.endsWith("V")) {
    return batter.IntentionalWalkSignaled
  }
  return result
}

const part = (kind: string) => ({ _tag: kind, fielders: Arr.empty() })

const isFlagKind = (kind: string): boolean =>
  [runner.StolenBase, runner.CaughtStealing, runner.Pickoff]
    .some((each) => each === kind)

const flaggedParts = (row: Row, text: string) => runnerColumns.flatMap(
  (columns) => {
    if (pickoffCaught(text, columns.next) &&
        (row[columns.pickoff] === "T" || row[columns.caught] === "T")) {
      return [{ ...part(runner.PickoffCaughtStealing), base: columns.next }]
    }
    if (row[columns.pickoff] === "T" ||
      (text.startsWith(pickoffCaughtCode) && row[columns.caught] === "T")) {
      return [text.startsWith(pickoffCaughtCode) ?
        { ...part(runner.PickoffCaughtStealing), base: columns.next } :
        { ...part(runner.Pickoff), base: columns.origin }]
    }
    if (row[columns.caught] === "T") {
      return [{ ...part(runner.CaughtStealing), base: columns.next }]
    }
    if (row[columns.steal] === "T") {
      return [{ ...part(runner.StolenBase), base: columns.next }]
    }
    return Arr.empty()
  })

const alongside = (row: Row, text: string) => [
  ...flaggedParts(row, text),
  ...(row.WP_FL === "T" ? [part(runner.WildPitch)] : Arr.empty()),
  ...(row.PB_FL === "T" ? [part(runner.PassedBall)] : Arr.empty()),
]

/** Translates a row and audits the credits before replay (T08a3). */
export const translate = (
  row: Row, text: string, onPitch: boolean, counts: Counts,
  examples?: CreditExamples,
  preview?: (event: GameEvent) => Result.Result<GameState, Untranslated>,
): Result.Result<GameEvent, Untranslated> => translateCauses(
  translateColumns, row, text, onPitch, counts, examples, preview)

/** T08a2's column translation, retained in full when credits are unread. */
export const translateLegacy = (
  row: Row, text: string, onPitch: boolean, counts: Counts,
): Result.Result<GameEvent, Untranslated> =>
  translateColumns(row, text, onPitch, counts)

/** A cause reading can remove only the tokens used to infer mixed parts. */
const translateColumns = (
  row: Row, text: string, onPitch: boolean, counts: Counts,
  mixedText = text,
): Result.Result<GameEvent, Untranslated> => {
  const result = batterResult(row, text)
  const kind = runnerCodes[row.EVENT_CD ?? Str.empty]
  const flags = flaggedParts(row, text)
  if (result === batter.GroundRuleDouble) count(counts, "read:DGR")
  if (kind === runner.Pickoff && text.startsWith(pickoffCaughtCode)) {
    count(counts, "read:POCS")
  }
  if (result === undefined && kind === undefined) {
    return Result.fail(new Untranslated({
      detail: `eventCode:${String(row.EVENT_CD)}`,
    }))
  }
  if (kind === runner.Balk && row.BAT_EVENT_FL === "T") {
    return Result.fail(new Untranslated({ detail: "balkAlongside" }))
  }
  const hasFlags = Arr.isArrayNonEmpty(flags)
  if (kind !== undefined && isFlagKind(kind) && !hasFlags) {
    return Result.fail(new Untranslated({ detail: "runnerPartFlags" }))
  }
  if (result === batter.HomeRun && row.BAT_DEST_ID === "0") {
    return Result.fail(new Untranslated({ detail: "batterOutAfterHomeRun" }))
  }
  if (row.WP_FL === "T" && row.PB_FL === "T") {
    return Result.fail(new Untranslated({ detail: "wildPitchAndPassedBall" }))
  }
  const mixed = mixedPart(row, mixedText, kind, hasFlags, counts)
  if (Result.isFailure(mixed)) {
    return Result.fail(new Untranslated({ detail: "combinedRunnerPlay" }))
  }
  if (kind !== undefined && mixed.success === undefined &&
      isFlagKind(kind) !== hasFlags) {
    return Result.fail(new Untranslated({ detail: "runnerPartFlags" }))
  }
  if (row.BATTEDBALL_CD && battedBallCodes[row.BATTEDBALL_CD] === undefined) {
    return Result.fail(new Untranslated({ detail: "battedBallCode" }))
  }
  if (row.FLD_CD && row.FLD_CD !== "0" &&
      positionCodes[row.FLD_CD] === undefined) {
    return Result.fail(new Untranslated({ detail: "fieldingCode" }))
  }
  const outcomes = outcomesFor(row, text,
    result !== undefined && result !== batter.FoulFlyError, counts)
  if (Result.isFailure(outcomes)) return Result.fail(outcomes.failure)
  if (result !== undefined) {
    if (interference(text)) count(counts, "read:interference")
    if (text.includes(`+${pickoffCaughtCode}`) && flags.some((each) =>
      Predicate.isTagged(each, runner.PickoffCaughtStealing))) {
      count(counts, "read:POCS")
    }
    return checked(batterEvent(row, text, result, outcomes.success))
  }
  if (kind !== undefined) {
    return checked(runnerEvent(row, text, kind, onPitch, outcomes.success,
      mixed.success))
  }
  return Result.fail(new Untranslated({ detail: "unknownPlay" }))
}

const batterEvent = (
  row: Row, text: string, result: BatterResult, runners: object,
) => {
  const type = battedBallCodes[row.BATTEDBALL_CD ?? Str.empty]
  const fieldingCode = result === batter.CatchersInterference ?
    row.ERR1_FLD_CD : row.FLD_CD
  const fielder = positionCodes[fieldingCode ?? Str.empty]
  return {
    _tag: GameEventKind.enums.BatterPlay, result, runners,
    assertedBatter: row.BAT_ID,
    fielders: fielder === undefined ? Arr.empty() : [fielder],
    alongside: alongside(row, text),
    ...(type === undefined ? {} : { battedBall: { type } }),
    marks: Object.entries(marks).filter(([flag]) => row[flag] === "T")
      .map(([, mark]) => mark)
      .concat(interference(text) ? [PlayMark.enums.Interference] : Arr.empty()),
  }
}

const runnerEvent = (
  row: Row, text: string, kind: string, onPitch: boolean, runners: object,
  mixed: string | undefined,
) => ({
  _tag: GameEventKind.enums.RunnerPlay, runners,
  timing: onPitch ? RunnerPlayTiming.enums.OnPitch :
    RunnerPlayTiming.enums.BetweenPitches,
  parts: isFlagKind(kind) || mixed !== undefined ?
    [...flaggedParts(row, text),
      ...(mixed === undefined ? Arr.empty() : [part(mixed)])]
    : [part(kind)],
})

/** Ruling 5 permits a WP/PB advance by a different, unflagged runner. */
const mixedPart = (
  row: Row, text: string, kind: string | undefined, hasFlags: boolean,
  counts: Counts,
): Result.Result<string | undefined, Untranslated> => {
  if (kind === undefined) return Result.succeed(undefined)
  const clauses = advances(text)
  const wild = kind === runner.WildPitch || row.WP_FL === "T" ||
    clauses.some((advance) => hasAdvanceCode(advance, advanceCodes.wildPitch))
  const passed = kind === runner.PassedBall || row.PB_FL === "T" ||
    clauses.some((advance) => hasAdvanceCode(advance, advanceCodes.passedBall))
  if (wild && passed) {
    return Result.fail(new Untranslated({ detail: "combinedRunnerPlay" }))
  }
  const extra = wild ? advanceCodes.wildPitch :
    passed ? advanceCodes.passedBall : undefined
  if (extra === undefined) return Result.succeed(undefined)
  const extraKind = extra === advanceCodes.wildPitch ?
    runner.WildPitch : runner.PassedBall
  if (!hasFlags && kind === extraKind) return Result.succeed(undefined)
  const marked = clauses.filter((advance) => hasAdvanceCode(advance, extra))
  const valid = Arr.isArrayNonEmpty(marked) && mixedAdvancesMatch(row, marked)
  if (!hasFlags || !(isFlagKind(kind) || kind === extraKind) || !valid) {
    return Result.fail(new Untranslated({ detail: "combinedRunnerPlay" }))
  }
  addCounts(counts, { [`read:advance:${extra}`]: Arr.length(marked) })
  return Result.succeed(extraKind)
}

/** A WP or PB token must occur in its own parenthesized advance group. */
const hasAdvanceCode = (advance: string, code: string): boolean =>
  advance.includes(`(${code})`)

/** Every marked advance belongs to an unflagged runner who moved. */
const mixedAdvancesMatch = (
  row: Row, marked: ReadonlyArray<string>,
): boolean => marked.every((advance) =>
  runnerColumns.some((columns, index) =>
    advancePattern.test(advance) &&
    advance.startsWith(String(index + 1)) &&
    Boolean(row[columns.player]) &&
    row[columns.destination] !== String(index + 1) &&
    row[columns.steal] !== "T" &&
    row[columns.caught] !== "T" && row[columns.pickoff] !== "T"))

/** Decodes an event without throwing, naming a malformed event. */
export const checked = (
  input: unknown,
): Result.Result<GameEvent, Untranslated> =>
  Result.mapError(decodeGameEvent(input),
    () => new Untranslated({ detail: "eventDecode" }))
