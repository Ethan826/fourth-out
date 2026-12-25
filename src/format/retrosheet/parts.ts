import { Array as Arr, Match, Option, Predicate, Result, String as Str }
  from "effect"
import { DestinationKind } from "../../domain/bases.ts"
import type {
  BatterPlayOutcomes, CreditGroup, RunnerOutcome,
} from "../../domain/outcomes.ts"
import { RunnerPlayKind } from "../../domain/plays.ts"
import { implicationOf, type RunnerPlayPart }
  from "../../domain/runner-parts.ts"
import { hasError, parenthetical, writeCredit } from "./credits.ts"
import { baseDigits, digitsOf } from "./digits.ts"
import {
  MissingRunnerFielders, refuse, UnexpectedRunnerFielders,
  type RetrosheetRefusal, type Written,
} from "./errors.ts"

const kinds = RunnerPlayKind.enums

/** Spell one runner part, requiring or refusing fielders by its syntax. */
export const writePart = (
  part: RunnerPlayPart, recordIndex: number, field: string,
  canceled = Option.none<typeof CreditGroup.Type>(),
): Written => {
  const uncredited = (token: string): Written =>
    Arr.isReadonlyArrayEmpty(part.fielders)
      ? Result.succeed(token)
      : refuse(UnexpectedRunnerFielders, recordIndex, `${field}.fielders`,
        "This runner part has no fielder syntax")
  const credited = (token: string): Written =>
    Arr.isReadonlyArrayEmpty(part.fielders)
      ? Option.match(canceled, {
        onNone: () => refuse(MissingRunnerFielders, recordIndex,
          `${field}.fielders`, "This runner part needs a fielder"),
        onSome: (group) => Result.succeed(
          Str.ReducerConcat.combineAll([token, writeCredit(group)])),
      })
      : Result.succeed(Str.ReducerConcat.combineAll([
        token, parenthetical(digitsOf(part.fielders)),
      ]))
  return Match.valueTags(part, {
    [kinds.StolenBase]: (item) => uncredited(`SB${baseDigits[item.base]}`),
    [kinds.CaughtStealing]: (item) => credited(`CS${baseDigits[item.base]}`),
    [kinds.PickoffCaughtStealing]: (item) =>
      credited(`POCS${baseDigits[item.base]}`),
    [kinds.Pickoff]: (item) => credited(`PO${baseDigits[item.base]}`),
    [kinds.WildPitch]: () => uncredited("WP"),
    [kinds.PassedBall]: () => uncredited("PB"),
    [kinds.Balk]: () => uncredited("BK"),
    [kinds.DefensiveIndifference]: () => uncredited("DI"),
    [kinds.OtherAdvance]: () => uncredited("OA"),
  })
}

type PartsText = readonly [ReadonlyArray<string>, BatterPlayOutcomes]

/** Write parts in order, consuming their canceled-out credits (T09e R5). */
export const writeParts = (
  parts: ReadonlyArray<RunnerPlayPart>, recordIndex: number, field: string,
  runners: BatterPlayOutcomes,
) => {
  const write = (previous: Result.Result<PartsText, RetrosheetRefusal>,
    part: RunnerPlayPart, index: number) => Result.flatMap(previous,
    (state) => appendPart(state, part, recordIndex,
      `${field}[${String(index)}]`))
  const initial: PartsText = [Arr.empty(), runners]
  const start: Result.Result<PartsText, RetrosheetRefusal> =
    Result.succeed(initial)
  return Arr.reduce(parts, start, write)
}

const appendPart = (
  [texts, runners]: PartsText, part: RunnerPlayPart,
  recordIndex: number, field: string,
): Result.Result<PartsText, RetrosheetRefusal> => {
  const moved = canceledCredit(part, runners)
  const group = Option.map(moved, ({ group }) => group)
  const remaining = Option.match(moved, {
    onNone: () => runners,
    onSome: ({ origin, outcome, index }) => ({
      ...runners,
      [origin]: Option.some({ ...outcome,
        credits: Arr.remove(outcome.credits, index) }),
    }),
  })
  return Result.map(writePart(part, recordIndex, field, group),
    (text): PartsText => [Arr.append(texts, text), remaining])
}

/** Only an otherwise uncredited out part can consume its runner's error. */
const canceledCredit = (part: RunnerPlayPart, runners: BatterPlayOutcomes) => {
  if (Arr.isReadonlyArrayNonEmpty(part.fielders)) return Option.none()
  return Option.flatMap(implicationOf(part), ([origin, destination]) =>
    Predicate.isTagged(destination, DestinationKind.enums.Out)
      ? Option.flatMap(runners[origin], (outcome) =>
        Option.map(firstError(outcome), ([group, index]) =>
          ({ origin, outcome, group, index })))
      : Option.none())
}

const firstError = (outcome: RunnerOutcome) =>
  Predicate.isTagged(outcome, DestinationKind.enums.Out)
    ? Option.none()
    : Arr.findFirstWithIndex(outcome.credits, hasError)
