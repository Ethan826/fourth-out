import { Array as Arr, Option, Predicate, Result, String as Str } from "effect"
import { decodeGameEvent, GameEventKind, type GameEvent } from
  "../../src/domain/events.ts"
import { BatterResult, PlayMark, RunnerPlayKind,
  RunnerPlayTiming } from "../../src/domain/plays.ts"
import type { GameState } from "../../src/domain/state.ts"
import { translateCauses, type AuditedTranslation } from "./advance-causes.ts"
import { batterCodes, battedBallCodes, positionCodes, runnerColumns } from
  "./columns.ts"
import { advances, interference, pickoffCaught, pickoffCaughtCode } from
  "./event-text.ts"
import type { Row } from "./input.ts"
import { outcomesFor } from "./outcomes.ts"
import { Untranslated } from "./problem.ts"
import { counted, tallyNames, tallySum, type Counted } from "./tally.ts"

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
  Arr.contains([runner.StolenBase, runner.CaughtStealing, runner.Pickoff], kind)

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

type Translation = Result.Result<GameEvent, Untranslated>

/** Translates a row and audits the credits before replay (T08a3). */
export const translate = (
  row: Row, text: string, onPitch: boolean,
  preview?: (event: GameEvent) => Result.Result<GameState, Untranslated>,
): AuditedTranslation =>
  translateCauses(translateColumns, row, text, onPitch, preview)

/** T08a2's column translation, retained in full when credits are unread. */
export const translateLegacy = (row: Row, text: string, onPitch: boolean):
  Counted<Translation> => translateColumns(row, text, onPitch)

/** A cause reading can remove only the tokens used to infer mixed parts. */
const translateColumns = (
  row: Row, text: string, onPitch: boolean, mixedText = text,
): Counted<Translation> => {
  const result = batterResult(row, text)
  const kind = runnerCodes[row.EVENT_CD ?? Str.empty]
  const hasFlags = Arr.isReadonlyArrayNonEmpty(flaggedParts(row, text))
  const readings = tallyNames(...Arr.getSomes([
    readingWhen(result === batter.GroundRuleDouble, "read:DGR"),
    readingWhen(kind === runner.Pickoff && text.startsWith(pickoffCaughtCode),
      "read:POCS"),
  ]))
  const early = earlyRefusal(row, result, kind, hasFlags)
  if (early !== undefined) return counted(refuse(early), readings)
  const mixed = mixedPart(row, mixedText, kind, hasFlags)
  const tally = tallySum.combine(readings, mixed.tally)
  if (Result.isFailure(mixed.value)) {
    return counted(Result.fail(mixed.value.failure), tally)
  }
  const late = columnRefusal(row, kind, hasFlags, mixed.value.success)
  if (late !== undefined) return counted(refuse(late), tally)
  const extra = mixed.value.success
  const translated = readPlay(row, text, onPitch, result, kind, extra)
  return counted(translated.value, tallySum.combine(tally, translated.tally))
}

const earlyRefusal = (row: Row, result: BatterResult | undefined,
  kind: string | undefined, hasFlags: boolean): string | undefined => {
  if (result === undefined && kind === undefined) {
    return `eventCode:${String(row.EVENT_CD)}`
  }
  if (kind === runner.Balk && row.BAT_EVENT_FL === "T") return "balkAlongside"
  const missingFlags = kind !== undefined && isFlagKind(kind) && !hasFlags
  if (missingFlags) return "runnerPartFlags"
  if (result === batter.HomeRun && row.BAT_DEST_ID === "0") {
    return "batterOutAfterHomeRun"
  }
  if (row.WP_FL === "T" && row.PB_FL === "T") return "wildPitchAndPassedBall"
  return undefined
}

const columnRefusal = (row: Row, kind: string | undefined, hasFlags: boolean,
  mixed: string | undefined): string | undefined => {
  if (mixed === undefined && kind !== undefined &&
      isFlagKind(kind) !== hasFlags) {
    return "runnerPartFlags"
  }
  const ball = row.BATTEDBALL_CD
  if (ball && battedBallCodes[ball] === undefined) return "battedBallCode"
  const field = row.FLD_CD
  return field && field !== "0" && positionCodes[field] === undefined ?
    "fieldingCode" : undefined
}

const readPlay = (row: Row, text: string, onPitch: boolean,
  result: BatterResult | undefined, kind: string | undefined,
  mixed: string | undefined): Counted<Translation> => {
  const includeBatter = result !== undefined && result !== batter.FoulFlyError
  const { value, tally } = outcomesFor(row, text, includeBatter)
  if (Result.isFailure(value)) return counted(Result.fail(value.failure), tally)
  if (result !== undefined) {
    const caught = Predicate.isTagged(runner.PickoffCaughtStealing)
    const pickoffRead = text.includes(`+${pickoffCaughtCode}`) &&
      flaggedParts(row, text).some(caught)
    const names = Arr.getSomes([
      readingWhen(interference(text), "read:interference"),
      readingWhen(pickoffRead, "read:POCS")])
    return counted(checked(batterEvent(row, text, result, value.success)),
      tallySum.combine(tally, tallyNames(...names)))
  }
  return counted(kind === undefined ? refuse("unknownPlay") :
    checked(runnerEvent(row, text, kind, onPitch, value.success, mixed)), tally)
}
const refuse = (detail: string) => Result.fail(new Untranslated({ detail }))
const readingWhen = (condition: boolean, name: string) =>
  condition ? Option.some(name) : Option.none()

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
): Counted<Result.Result<string | undefined, Untranslated>> => {
  if (kind === undefined) return counted(Result.succeed(undefined))
  const clauses = advances(text)
  const wild = kind === runner.WildPitch || row.WP_FL === "T" ||
    clauses.some((advance) => hasAdvanceCode(advance, advanceCodes.wildPitch))
  const passed = kind === runner.PassedBall || row.PB_FL === "T" ||
    clauses.some((advance) => hasAdvanceCode(advance, advanceCodes.passedBall))
  if (wild && passed) return counted(refuse("combinedRunnerPlay"))
  const extra = wild ? advanceCodes.wildPitch :
    passed ? advanceCodes.passedBall : undefined
  if (extra === undefined) return counted(Result.succeed(undefined))
  const extraKind = extra === advanceCodes.wildPitch ?
    runner.WildPitch : runner.PassedBall
  if (!hasFlags && kind === extraKind) return counted(Result.succeed(undefined))
  const marked = clauses.filter((advance) => hasAdvanceCode(advance, extra))
  const valid = Arr.isArrayNonEmpty(marked) && mixedAdvancesMatch(row, marked)
  if (!hasFlags || !(isFlagKind(kind) || kind === extraKind) || !valid) {
    return counted(refuse("combinedRunnerPlay"))
  }
  const tally = { [`read:advance:${extra}`]: Arr.length(marked) }
  return counted(Result.succeed(extraKind), tally)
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
