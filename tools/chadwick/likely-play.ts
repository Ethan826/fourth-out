import {
  Array as Arr, Match, Option, Predicate, Result, Schema, String as Str,
} from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { GameEventKind, type BatterPlay } from "../../src/domain/events.ts"
import {
  LikelyOutCount, PlayButton, type LikelyEntry, type LikelyPlace,
  type LikelySituation,
} from "../../src/domain/likely-results.ts"
import { BattedBallType, BatterResult, RunnerPlayKind } from
  "../../src/domain/plays.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import type { ResolvedOutcome, ResolvedPlay } from
  "../../src/domain/resolution.ts"
import type { RunnerPlayPart } from "../../src/domain/runner-parts.ts"
import type { GameState } from "../../src/domain/state.ts"
import { hasError } from "../../src/format/retrosheet/credits.ts"
import { baseCodes, positionCodes } from "./columns.ts"

/** A real play's table entry and most specific situation. */
export interface LikelyObservation {
  /** Key with any fielders. The observation also counts in the broad row. */
  readonly situation: LikelySituation
  /** Observed destinations and order. */
  readonly entry: LikelyEntry
}

const button = PlayButton.enums
const batter = RunnerOrigin.enums.Batter
const bases = [Base.enums.First, Base.enums.Second, Base.enums.Third]
const noBatter = "unsupportedBatterResult"
const missingBall = "fieldedOutWithoutBattedBall"
const mixedParts = "unsupportedRunnerParts"
const hitsAndChoice: ReadonlyArray<PlayButton> =
  [button.Single, button.Double, button.Triple, button.FieldersChoice]
const ballButtons: Readonly<Record<BattedBallType, PlayButton>> = {
  [BattedBallType.enums.Ground]: button.Ground,
  [BattedBallType.enums.Fly]: button.Fly,
  [BattedBallType.enums.Line]: button.Line,
  [BattedBallType.enums.Pop]: button.Pop,
  [BattedBallType.enums.GroundBunt]: button.Bunt,
  [BattedBallType.enums.PopBunt]: button.Bunt,
  [BattedBallType.enums.LineBunt]: button.Bunt,
}
const resultButtons: Readonly<Partial<Record<BatterResult, PlayButton>>> = {
  [BatterResult.enums.Single]: button.Single,
  [BatterResult.enums.Double]: button.Double,
  [BatterResult.enums.Triple]: button.Triple,
  [BatterResult.enums.ReachedOnError]: button.Error,
  [BatterResult.enums.FieldersChoice]: button.FieldersChoice,
}
const runnerButtons: Readonly<Record<RunnerPlayKind, PlayButton>> = {
  [RunnerPlayKind.enums.StolenBase]: button.Steal,
  [RunnerPlayKind.enums.CaughtStealing]: button.CaughtStealing,
  [RunnerPlayKind.enums.WildPitch]: button.WildPitch,
  [RunnerPlayKind.enums.PassedBall]: button.PassedBall,
  [RunnerPlayKind.enums.Balk]: button.Balk,
  [RunnerPlayKind.enums.Pickoff]: button.Pickoff,
  [RunnerPlayKind.enums.PickoffCaughtStealing]: button.PickoffCaughtStealing,
  [RunnerPlayKind.enums.DefensiveIndifference]: button.DefensiveIndifference,
  [RunnerPlayKind.enums.OtherAdvance]: button.OtherAdvance,
}

type BeforePlay = Pick<LikelySituation, "bases" | "outs">

/** Classify a resolved play from its pre-play state and original text. */
export const observeLikelyPlay = (
  { outs, bases: occupied }: GameState,
  { play, outcomes }: ResolvedPlay,
  text: string,
): Result.Result<LikelyObservation, string> =>
  Result.gen(function* () {
    const outCount = yield* readOuts(outs)
    const starting = bases.filter((base) => Option.isSome(occupied[base]))
    const runners = yield* runnerPlaces(outcomes, starting)
    const before = { outs: outCount, bases: starting }
    if (Predicate.isTagged(play, GameEventKind.enums.RunnerPlay)) {
      return yield* observeRunner(play.parts, before, runners)
    }
    const [main = Str.empty] = text.split(/[/.]/u)
    return yield* observeBatter(play, outcomes[batter], before, runners, main)
  })

const observeRunner = (
  parts: ReadonlyArray<RunnerPlayPart>, before: BeforePlay,
  runners: ReadonlyArray<LikelyPlace>,
): Result.Result<LikelyObservation, string> =>
  Result.gen(function* () {
    const kind = yield* runnerButton(parts)
    return {
      situation: { ...before, button: kind, fielders: Arr.empty() },
      entry: { batter: Option.none(), runners, outOrder: Arr.empty(),
        partBases: Option.some(Arr.getSomes(Arr.map(parts, partBase))) },
    }
  })

const observeBatter = (
  play: typeof BatterPlay.Type, resolved: Option.Option<ResolvedOutcome>,
  before: BeforePlay, runners: ReadonlyArray<LikelyPlace>, main: string,
): Result.Result<LikelyObservation, string> =>
  Result.gen(function* () {
    const kind = yield* batterButton(play, main)
    const missing = () => "missingBatterOutcome"
    const outcome = yield* Result.fromOption(resolved, missing)
    const placed = placeOf(outcome)
    const place = kind === button.Error ? { ...placed, onError: false } : placed
    return {
      situation: { ...before, button: kind, fielders: fieldersOf(main, kind) },
      entry: { batter: Option.some(place), runners,
        outOrder: outsOf(main, kind, place), partBases: Option.none() },
    }
  })

const isOutCount = Schema.is(LikelyOutCount)
const readOuts = (
  outs: number,
): Result.Result<LikelySituation["outs"], string> =>
  isOutCount(outs) ? Result.succeed(outs) :
    Result.fail("outsOutsideHalfInning")

const runnerPlaces = (
  outcomes: ResolvedPlay["outcomes"], bases: ReadonlyArray<Base>,
) => {
  const readPlace = (base: Base) => Result.map(
    Result.fromOption(outcomes[base], () => "missingRunnerOutcome"), placeOf)
  return Result.all(Arr.map(bases, readPlace))
}

const batterButton = (
  { result, battedBall }: typeof BatterPlay.Type, main: string,
) => {
  if (/^[1-9]+E[1-9]/u.test(main)) return Result.succeed(button.Error)
  if (result === BatterResult.enums.FieldedOut) {
    const type = Option.flatMap(battedBall, (ball) => ball.type)
    return Result.map(Result.fromOption(type, () => missingBall),
      (kind) => ballButtons[kind])
  }
  const found = Option.fromUndefinedOr(resultButtons[result])
  return Result.fromOption(found, () => noBatter)
}

const runnerButton = (parts: ReadonlyArray<RunnerPlayPart>) => {
  const [head, second] = parts
  if (head !== undefined && Arr.length(parts) === 1) {
    const { _tag: kind } = head
    return Result.succeed(runnerButtons[kind])
  }
  const stolen = RunnerPlayKind.enums.StolenBase
  if (Arr.length(parts) === 2 && Predicate.isTagged(head, stolen) &&
      Predicate.isTagged(second, stolen)) return Result.succeed(button.Steal)
  return Result.fail(mixedParts)
}

const partBase = (part: RunnerPlayPart) =>
  "base" in part ? Option.some(part.base) : Option.none()

const placeOf = ({ destination, stated }: ResolvedOutcome): LikelyPlace => {
  const onError = Option.exists(stated, ({ credits }) => credits.some(hasError))
  return Match.valueTags(destination, {
    [DestinationKind.enums.Reached]: ({ base }) =>
      ({ base, retired: false, onError }),
    [DestinationKind.enums.Home]: () =>
      ({ base: PlateBase.enums.HomePlate, retired: false, onError }),
    [DestinationKind.enums.Out]: ({ at }) =>
      ({ base: at, retired: true, onError }),
  })
}

const fieldersOf = (
  main: string, kind: PlayButton,
): ReadonlyArray<FieldingPosition> => {
  const handlers = main.replace(/\([^)]*\)/gu, Str.empty)
  const digits = handlers.match(/[1-9]/gu) ?? Arr.empty()
  const distinct = digits.filter((digit, index) => digit !== digits[index - 1])
  const selected = hitsAndChoice.includes(kind) ? Arr.take(distinct, 1) :
    distinct
  const position = (digit: string) =>
    Option.fromUndefinedOr(positionCodes[digit])
  return Arr.getSomes(Arr.map(selected, position))
}

const outsOf = (main: string, kind: PlayButton, place: LikelyPlace) => {
  if (hitsAndChoice.includes(kind) || kind === button.Error) {
    return Arr.empty<RunnerOrigin>()
  }
  const groups = Array.from(main.matchAll(/\(([B123])\)/gu))
  const marked = Arr.getSomes(Arr.map(groups, readOut))
  if (!marked.some((origin) => origin !== batter)) {
    return Arr.empty<RunnerOrigin>()
  }
  const implicitBatter = place.retired &&
    place.base === PlateBase.enums.First && !marked.includes(batter)
  return implicitBatter ?
    Arr.append(marked, batter) : marked
}

const readOut = (group: RegExpMatchArray): Option.Option<RunnerOrigin> => {
  const code = group[1] ?? Str.empty
  return code === "B" ? Option.some(batter) :
    Option.fromUndefinedOr(baseCodes[code])
}
