import {
  Array as Arr, Boolean, HashSet, Match, Option, Predicate, Record as Rec,
  Result, String,
} from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../domain/bases.ts"
import { GameEventKind } from "../../domain/events.ts"
import type { ExportBatterPlay } from "../../domain/export-records.ts"
import type { ExportPlay } from "../../domain/export.ts"
import { batterOutOnAdvance, mainOutOrigins } from "../../domain/out-chain.ts"
import type { BatterPlayOutcomes, CreditGroup, RunnerOutcome } from
  "../../domain/outcomes.ts"
import { BattedBallType, BatterResult, PlayMark } from "../../domain/plays.ts"
import type { BattedBall } from "../../domain/play-records.ts"
import { writeAdvances } from "./advances.ts"
import { writeChain } from "./chain.ts"
import { creditOrder, hasError, writeCreditBody } from "./credits.ts"
import {
  InterferenceFielderCount, InvalidBattedBallLocation, MissingBatterFielder,
  MultipleErrorFielders, UnexpectedBatterFielders, refuse, writeText,
  type Written,
} from "./errors.ts"
import { writeParts } from "./parts.ts"

const results = BatterResult.enums
const tokens: Readonly<Record<BatterResult, string>> = {
  [results.FieldedOut]: String.empty,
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
): Written => Match.valueTags(play, {
  [GameEventKind.enums.BatterPlay]: (play) => writeBatter(play, recordIndex),
  [GameEventKind.enums.RunnerPlay]: (play) => Result.gen(function* () {
    const [parts, remaining] = yield* writeParts(play.parts, recordIndex,
      "play.parts", orderedOutcomes(play))
    const advances = yield* writeAdvances(play, remaining, Arr.empty(),
      recordIndex)
    return String.ReducerConcat.combineAll([Arr.join(parts, ";"), advances])
  }),
})

const orderedOutcomes = (play: ExportPlay): BatterPlayOutcomes =>
  Rec.map({ [RunnerOrigin.enums.Batter]: Option.none(), ...play.runners },
    (stated) => Option.map(stated, (outcome) =>
      ({ ...outcome, credits: creditOrder(outcome.credits) })))

const writeBatter = (
  play: typeof ExportBatterPlay.Type, recordIndex: number,
): Written => Result.gen(function* () {
  const chain = mainOutOrigins(play)
  const error = mainErrorGroup(play, chain)
  const result = yield* Option.match(error, {
    onNone: () => writeResult(play, chain, recordIndex),
    onSome: (group) => Result.succeed(writeCreditBody(group)),
  })
  const [parts, remaining] = yield* writeParts(play.alongside, recordIndex,
    "play.alongside", batterAdvances(play, error, chain))
  const modifiers = yield* writeModifiers(play, recordIndex)
  const advances = yield* writeAdvances(play, remaining, chain, recordIndex)
  const alongside = Boolean.match(Arr.isReadonlyArrayNonEmpty(parts), {
    onTrue: () => String.ReducerConcat.combineAll(["+", Arr.join(parts, ";")]),
    onFalse: () => String.empty,
  })
  return String.ReducerConcat.combineAll([
    result, alongside, modifiers, advances,
  ])
})

/** T09f task ruling 4: select the main error from the batter's stored credit order. */
const mainErrorGroup = (
  play: typeof ExportBatterPlay.Type, chain: ReadonlyArray<Base>,
) => {
  if (play.result !== results.FieldedOut ||
    Arr.isReadonlyArrayNonEmpty(play.fielders) ||
    Arr.isReadonlyArrayNonEmpty(chain) ||
    HashSet.has(play.marks, PlayMark.enums.Throw)) return Option.none<
      typeof CreditGroup.Type>()
  return Option.flatMap(play.runners[RunnerOrigin.enums.Batter], (outcome) =>
    Predicate.isTagged(outcome, DestinationKind.enums.Out) ||
    !Arr.every(Arr.drop(outcome.credits, 1), hasError)
      ? Option.none()
      : Option.filter(Arr.head(outcome.credits), mainErrorShape))
}

/** T09f task ruling 4: a nonthrowing error must follow at least one clean handler. */
const mainErrorShape = (group: typeof CreditGroup.Type) => {
  const clean = Arr.take(group.handlers, Arr.length(group.handlers) - 1)
  return !group.throwingError && Arr.isReadonlyArrayNonEmpty(clean) &&
    Arr.every(clean, (handler) => !handler.madeError) &&
    Option.exists(Arr.last(group.handlers), (handler) => handler.madeError)
}

/**
 * The batter's advance after the main part: past a main-part error, the
 * groups after the first; on a chained play, every group in stored order,
 * as the checker's reader returns them (T09f R9, T09g R2).
 * A safe batter uses `-`; a credited batter out uses `X` and refuses mixed
 * groups.
 */
const batterAdvances = (play: typeof ExportBatterPlay.Type,
  error: Option.Option<typeof CreditGroup.Type>, chain: ReadonlyArray<Base>,
): BatterPlayOutcomes => {
  const outcomes = orderedOutcomes(play)
  const origin = RunnerOrigin.enums.Batter
  const outcome = play.runners[origin]
  const remaining = Option.isSome(error)
    ? Option.filter(Option.map(outcome, (each) => ({ ...each,
      credits: Arr.drop(each.credits, 1) })), needsAdvance)
    : Arr.isReadonlyArrayNonEmpty(chain) ? outcome : outcomes[origin]
  return { ...outcomes, [origin]: remaining }
}

const needsAdvance = (outcome: RunnerOutcome) =>
  !Predicate.isTagged(outcome, DestinationKind.enums.Reached) ||
  outcome.base !== Base.enums.First || Option.isSome(outcome.cause) ||
  Arr.isReadonlyArrayNonEmpty(outcome.credits)

const requiresFielder: ReadonlyArray<BatterResult> = [
  results.FieldedOut, results.ReachedOnError, results.FoulFlyError,
]
const forbidsFielders: ReadonlyArray<BatterResult> = [
  results.Walk, results.IntentionalWalk, results.IntentionalWalkSignaled,
  results.HitByPitch,
]
const isError = (result: BatterResult) =>
  result === results.ReachedOnError || result === results.FoulFlyError

/** A chain alone spells a fielded out with a stated safe batter (T09f R9)
 * or a batter's credited out on an advance (T09g R2).
 */
const chainSpellsResult = (
  play: typeof ExportBatterPlay.Type, chain: ReadonlyArray<Base>,
): boolean => Arr.isReadonlyArrayNonEmpty(chain) &&
  (batterOutOnAdvance(play) ||
    Option.exists(play.runners[RunnerOrigin.enums.Batter], (outcome) =>
      !Predicate.isTagged(outcome, DestinationKind.enums.Out)))

/** Refuse missing, excess or forbidden credits by batter result. */
const writeResult = (
  play: typeof ExportBatterPlay.Type, chain: ReadonlyArray<Base>, recordIndex: number,
): Written => {
  const field = "play.fielders"
  const count = Arr.length(play.fielders)
  if (play.result === results.CatchersInterference && count !== 1) {
    return refuse(InterferenceFielderCount, recordIndex, field,
      "Interference needs exactly one fielder")
  }
  if (Arr.contains(requiresFielder, play.result) && count === 0 &&
    !chainSpellsResult(play, chain)) {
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
  return Result.succeed(String.ReducerConcat.combineAll([
    tokens[play.result], writeChain(play, chain),
  ]))
}

const writeModifiers = (
  play: typeof ExportBatterPlay.Type, recordIndex: number,
): Written => Result.gen(function* () {
  const ball = yield* Option.match(play.battedBall, {
    onNone: () => Result.succeed(String.empty),
    onSome: (ball) => writeBall(ball, recordIndex),
  })
  const hasMark = (mark: PlayMark) => HashSet.has(play.marks, mark)
  const writeMark = (mark: PlayMark) => `/${markTokens[mark]}`
  const marks = Arr.filter(Rec.values(PlayMark.enums), hasMark)
  return String.ReducerConcat.combineAll([ball, ...Arr.map(marks, writeMark)])
})

const writeBall = (ball: BattedBall, recordIndex: number): Written =>
  Result.gen(function* () {
    const type = Option.match(ball.type, {
      onNone: () => String.empty, onSome: (type) => ballTypes[type],
    })
    const location = yield* Option.match(ball.location, {
      onNone: () => Result.succeed(String.empty),
      onSome: (location) => writeLocation(location, recordIndex),
    })
    return `/${type}${location}`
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
