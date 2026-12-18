import {
  Array as Arr, HashSet, Match, Option, Record as Rec, Result,
} from "effect"
import { GameEventKind, type BatterPlay } from "../../domain/events.ts"
import type { ExportPlay } from "../../domain/export.ts"
import { BattedBallType, BatterResult, PlayMark } from "../../domain/plays.ts"
import type { BattedBall } from "../../domain/play-records.ts"
import { writeAdvances } from "./advances.ts"
import { digitsOf } from "./digits.ts"
import {
  InterferenceFielderCount, InvalidBattedBallLocation, MissingBatterFielder,
  MultipleErrorFielders, UnexpectedBatterFielders, refuse, writeText,
  type Written,
} from "./errors.ts"
import { writeParts } from "./parts.ts"

const results = BatterResult.enums
const tokens: Readonly<Record<BatterResult, string>> = {
  [results.FieldedOut]: "",
  [results.Strikeout]: "K",
  [results.Single]: "S",
  [results.Double]: "D",
  [results.Triple]: "T",
  [results.HomeRun]: "HR",
  [results.GroundRuleDouble]: "DGR",
  [results.Walk]: "W",
  [results.IntentionalWalk]: "IW",
  [results.IntentionalWalkSignaled]: "IW",
  [results.HitByPitch]: "HP",
  [results.ReachedOnError]: "E",
  [results.FieldersChoice]: "FC",
  [results.CatchersInterference]: "C/E",
  [results.FoulFlyError]: "FLE",
}
const ballTypes: Readonly<Record<BattedBallType, string>> = {
  [BattedBallType.enums.Ground]: "G",
  [BattedBallType.enums.Line]: "L",
  [BattedBallType.enums.Pop]: "P",
  [BattedBallType.enums.Fly]: "F",
  [BattedBallType.enums.GroundBunt]: "BG",
  [BattedBallType.enums.PopBunt]: "BP",
  [BattedBallType.enums.LineBunt]: "BL",
}
const markTokens: Readonly<Record<PlayMark, string>> = {
  [PlayMark.enums.ForceOut]: "FO",
  [PlayMark.enums.DoublePlay]: "DP",
  [PlayMark.enums.GroundedIntoDoublePlay]: "GDP",
  [PlayMark.enums.LinedIntoDoublePlay]: "LDP",
  [PlayMark.enums.TriplePlay]: "TP",
  [PlayMark.enums.SacrificeFly]: "SF",
  [PlayMark.enums.SacrificeHit]: "SH",
  [PlayMark.enums.Interference]: "INT",
  [PlayMark.enums.Obstruction]: "OBS",
  [PlayMark.enums.InsideTheParkHomeRun]: "IPHR",
  [PlayMark.enums.Throw]: "TH",
}

/** Encode a normalized play, without deriving any unstated outcomes. */
export const encodeEventField = (
  play: ExportPlay, recordIndex = 0,
): Written => Result.gen(function* () {
  const text = yield* Match.valueTags(play, {
    [GameEventKind.enums.BatterPlay]: (play) => writeBatter(play, recordIndex),
    [GameEventKind.enums.RunnerPlay]: (play) =>
      writeParts(play.parts, recordIndex, "play.parts"),
  })
  const advances = yield* writeAdvances(play.runners, recordIndex)
  return text + advances
})

const writeBatter = (
  play: typeof BatterPlay.Type, recordIndex: number,
): Written => Result.gen(function* () {
  const result = yield* writeResult(play, recordIndex)
  const alongside = yield* writeParts(play.alongside, recordIndex,
    "play.alongside")
  const modifiers = yield* writeModifiers(play, recordIndex)
  return result + (alongside === "" ? "" : "+" + alongside) + modifiers
})

const requiresFielder: ReadonlyArray<BatterResult> = [
  results.FieldedOut, results.ReachedOnError, results.FoulFlyError,
]
const forbidsFielders: ReadonlyArray<BatterResult> = [
  results.Walk, results.IntentionalWalk, results.IntentionalWalkSignaled,
  results.HitByPitch,
]
const isError = (result: BatterResult) =>
  result === results.ReachedOnError || result === results.FoulFlyError

/** Refuse missing, excess or forbidden credits by batter result. */
const writeResult = (
  play: typeof BatterPlay.Type, recordIndex: number,
): Written => {
  const field = "play.fielders"
  const count = Arr.length(play.fielders)
  if (play.result === results.CatchersInterference && count !== 1) {
    return refuse(InterferenceFielderCount, recordIndex, field,
      "Interference needs exactly one fielder")
  }
  if (Arr.contains(requiresFielder, play.result) && count === 0) {
    return refuse(MissingBatterFielder, recordIndex, field,
      "This batter result needs a fielder")
  }
  if (isError(play.result) && count > 1) {
    return refuse(MultipleErrorFielders, recordIndex, field,
      "An error needs exactly one fielder")
  }
  if (Arr.contains(forbidsFielders, play.result) && count > 0) {
    return refuse(UnexpectedBatterFielders, recordIndex, field,
      "This batter result has no fielder syntax")
  }
  return Result.succeed(tokens[play.result] + digitsOf(play.fielders))
}

const writeModifiers = (
  play: typeof BatterPlay.Type, recordIndex: number,
): Written => Result.gen(function* () {
  const ball = yield* Option.match(play.battedBall, {
    onNone: () => Result.succeed(""),
    onSome: (ball) => writeBall(ball, recordIndex),
  })
  const hasMark = (mark: PlayMark) => HashSet.has(play.marks, mark)
  const writeMark = (mark: PlayMark) => "/" + markTokens[mark]
  const marks = Arr.filter(Rec.values(PlayMark.enums), hasMark)
  return ball + Arr.join(Arr.map(marks, writeMark), "")
})

const writeBall = (ball: BattedBall, recordIndex: number): Written =>
  Result.gen(function* () {
    const type = Option.match(ball.type, {
      onNone: () => "", onSome: (type) => ballTypes[type],
    })
    const location = yield* Option.match(ball.location, {
      onNone: () => Result.succeed(""),
      onSome: (location) => writeLocation(location, recordIndex),
    })
    return "/" + type + location
  })

/** Write a location using only letters, digits and an optional final sign. */
const writeLocation = (location: string, recordIndex: number): Written => {
  const field = "play.battedBall.location"
  const validate = (text: string): Written =>
    /^[0-9A-Z]+[+-]?$/u.test(text)
      ? Result.succeed(text)
      : refuse(InvalidBattedBallLocation, recordIndex, field,
        "Use digits or capital letters, optionally ending in + or -")
  return Result.flatMap(writeText(recordIndex, field, location), validate)
}
