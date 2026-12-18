import { Result } from "effect"
import { decodeGameEvent, GameEventKind, type GameEvent } from
  "../../src/domain/events.ts"
import { BatterResult, BattedBallType, PlayMark, RunnerPlayKind,
  RunnerPlayTiming } from "../../src/domain/plays.ts"
import { positionCodes, runnerColumns } from "./columns.ts"
import type { Row } from "./input.ts"
import { outcomesFor } from "./outcomes.ts"
import { count, type Counts, Untranslated } from "./problem.ts"

const batter = BatterResult.enums
const runner = RunnerPlayKind.enums
const batterCodes: Readonly<Record<string, BatterResult>> = {
  "2": batter.FieldedOut, "3": batter.Strikeout,
  "13": batter.FoulFlyError, "14": batter.Walk,
  "15": batter.IntentionalWalk, "16": batter.HitByPitch,
  "17": batter.CatchersInterference, "18": batter.ReachedOnError,
  "19": batter.FieldersChoice, "20": batter.Single, "21": batter.Double,
  "22": batter.Triple, "23": batter.HomeRun,
}
const runnerCodes: Readonly<Record<string, string>> = {
  "4": runner.StolenBase, "5": runner.DefensiveIndifference,
  "6": runner.CaughtStealing, "8": runner.Pickoff, "9": runner.WildPitch,
  "10": runner.PassedBall, "11": runner.Balk, "12": runner.OtherAdvance,
}
const types: Readonly<Record<string, string>> = {
  G: BattedBallType.enums.Ground, F: BattedBallType.enums.Fly,
  L: BattedBallType.enums.Line, P: BattedBallType.enums.Pop,
}
const marks: Readonly<Record<string, string>> = {
  SH_FL: PlayMark.enums.SacrificeHit, SF_FL: PlayMark.enums.SacrificeFly,
  DP_FL: PlayMark.enums.DoublePlay, TP_FL: PlayMark.enums.TriplePlay,
  GDP_FL: PlayMark.enums.GroundedIntoDoublePlay,
}

/** Whether the row's code names a supported runner play (ruling 5). */
export const isRunnerRow = (row: Row): boolean =>
  runnerCodes[row.EVENT_CD ?? ""] !== undefined

/** Maps a Chadwick batter code and the two approved text readings. */
export const batterResult = (row: Row, text: string) => {
  const result = batterCodes[row.EVENT_CD ?? ""]
  if (result === batter.Double && text.startsWith("DGR")) {
    return batter.GroundRuleDouble
  }
  if (result === batter.IntentionalWalk && row.PITCH_SEQ_TX?.endsWith("V")) {
    return batter.IntentionalWalkSignaled
  }
  return result
}

const part = (kind: string) => ({ _tag: kind, fielders: [] })

const flaggedParts = (row: Row, text: string) => runnerColumns.flatMap(
  (columns) => {
    if (row[columns.pickoff] === "T" ||
      (text.startsWith("POCS") && row[columns.caught] === "T")) {
      return [text.startsWith("POCS") ?
        { ...part(runner.PickoffCaughtStealing), base: columns.next } :
        { ...part(runner.Pickoff), base: columns.origin }]
    }
    if (row[columns.caught] === "T") {
      return [{ ...part(runner.CaughtStealing), base: columns.next }]
    }
    if (row[columns.steal] === "T") {
      return [{ ...part(runner.StolenBase), base: columns.next }]
    }
    return []
  })

const alongside = (row: Row, text: string) => [
  ...flaggedParts(row, text),
  ...(row.WP_FL === "T" ? [part(runner.WildPitch)] : []),
  ...(row.PB_FL === "T" ? [part(runner.PassedBall)] : []),
]

/** Translates a row into a checked event using only approved columns. */
export const translate = (
  row: Row, text: string, onPitch: boolean, counts: Counts,
): Result.Result<GameEvent, Untranslated> => {
  const result = batterResult(row, text)
  const kind = runnerCodes[row.EVENT_CD ?? ""]
  const flags = flaggedParts(row, text)
  if (result === batter.GroundRuleDouble) count(counts, "read:DGR")
  if (kind === runner.Pickoff && text.startsWith("POCS")) {
    count(counts, "read:POCS")
  }
  if (result === undefined && kind === undefined) {
    return Result.fail(new Untranslated({
      detail: "eventCode:" + String(row.EVENT_CD),
    }))
  }
  if (kind === runner.Balk && row.BAT_EVENT_FL === "T") {
    return Result.fail(new Untranslated({ detail: "balkAlongside" }))
  }
  if (kind !== undefined) {
    const flagKind = [runner.StolenBase, runner.CaughtStealing, runner.Pickoff]
      .some((each) => each === kind)
    if (flagKind !== (flags.length > 0)) {
      return Result.fail(new Untranslated({ detail: "runnerPartFlags" }))
    }
  }
  if (result === batter.HomeRun && row.BAT_DEST_ID === "0") {
    return Result.fail(new Untranslated({ detail: "batterOutAfterHomeRun" }))
  }
  if (row.WP_FL === "T" && row.PB_FL === "T") {
    return Result.fail(new Untranslated({ detail: "wildPitchAndPassedBall" }))
  }
  if (kind !== undefined &&
      ((row.WP_FL === "T" && kind !== runner.WildPitch) ||
       (row.PB_FL === "T" && kind !== runner.PassedBall))) {
    return Result.fail(new Untranslated({ detail: "combinedRunnerPlay" }))
  }
  if (row.BATTEDBALL_CD && types[row.BATTEDBALL_CD] === undefined) {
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
    return checked(batterEvent(row, text, result, outcomes.success))
  }
  if (kind !== undefined) {
    return checked(runnerEvent(row, text, kind, onPitch, outcomes.success))
  }
  return Result.fail(new Untranslated({ detail: "unknownPlay" }))
}

const batterEvent = (
  row: Row, text: string, result: BatterResult, runners: object,
) => {
  const type = types[row.BATTEDBALL_CD ?? ""]
  const fielder = positionCodes[row.FLD_CD ?? ""]
  return {
    _tag: GameEventKind.enums.BatterPlay, result, runners,
    assertedBatter: row.BAT_ID,
    fielders: fielder === undefined ? [] : [fielder],
    alongside: alongside(row, text),
    ...(type === undefined ? {} : { battedBall: { type } }),
    marks: Object.entries(marks).filter(([flag]) => row[flag] === "T")
      .map(([, mark]) => mark),
  }
}

const runnerEvent = (
  row: Row, text: string, kind: string, onPitch: boolean, runners: object,
) => ({
  _tag: GameEventKind.enums.RunnerPlay, runners,
  timing: onPitch ? RunnerPlayTiming.enums.OnPitch :
    RunnerPlayTiming.enums.BetweenPitches,
  parts: [runner.StolenBase, runner.CaughtStealing, runner.Pickoff]
    .some((flaggedKind) => flaggedKind === kind) ?
    flaggedParts(row, text) : [part(kind)],
})

/** Decodes an event without throwing, naming a malformed event. */
export const checked = (
  input: unknown,
): Result.Result<GameEvent, Untranslated> =>
  Result.mapError(decodeGameEvent(input),
    () => new Untranslated({ detail: "eventDecode" }))
