import { Array as Arr, Option, Predicate, String as Str } from "effect"
import { DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterPlay, GameEventKind, RunnerPlay, type GameEvent } from
  "../../src/domain/events.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { BatterResult, batterDefaultsToOut } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { implicationOf, type RunnerPlayPart } from
  "../../src/domain/runner-parts.ts"
import { positionCodes } from "./columns.ts"
import { hasError } from "./credit-placement.ts"
import type { Row } from "./input.ts"

/** The three multisets of fielding credits for a single play. */
export interface FieldingCredits {
  /** One position for each putout, with repeats retained. */
  readonly putouts: ReadonlyArray<FieldingPosition>
  /** One position per assisting fielder per out or canceled out. */
  readonly assists: ReadonlyArray<FieldingPosition>
  /** One position per charged error. */
  readonly errors: ReadonlyArray<FieldingPosition>
}

const out = DestinationKind.enums.Out
const batter = BatterResult.enums
const batterOrigin = RunnerOrigin.enums.Batter
/** Number of slots for each credit kind in Chadwick's full CSV. */
const columnCounts = { putouts: 3, assists: 10, errors: 3 }
const prefixes = { putouts: "PO", assists: "ASS", errors: "ERR" }

/** Credits derived from the domain play under OBR 9.09 and 9.10. */
export const creditsOf = (event: GameEvent): FieldingCredits => {
  if (Predicate.isTagged(event, GameEventKind.enums.BatterPlay)) {
    return combine([batterCredits(event), ...outcomeCredits(event),
      ...event.alongside.map((part) => partCredits(event, part))])
  }
  if (Predicate.isTagged(event, GameEventKind.enums.RunnerPlay)) {
    return combine([...outcomeCredits(event),
      ...event.parts.map((part) => partCredits(event, part))])
  }
  return emptyCredits()
}

/** Compares the three multisets, naming every differing kind. */
export const creditDifferences = (event: GameEvent, row: Row) => {
  const derived = creditsOf(event)
  const expected = statedCredits(row)
  const kinds: ReadonlyArray<keyof FieldingCredits> =
    ["putouts", "assists", "errors"]
  return kinds.filter((kind) =>
    multiset(derived[kind]) !== multiset(expected[kind]))
}

/** Chadwick's repeated columns in their stated order, with zero omitted. */
export const statedCredits = (row: Row): FieldingCredits => ({
  putouts: columnCredits(row, "putouts"),
  assists: columnCredits(row, "assists"),
  errors: columnCredits(row, "errors"),
})

const columnCredits = (row: Row, kind: keyof FieldingCredits) =>
  Array.from({ length: columnCounts[kind] }, (_, index) =>
    positionCodes[row[Str.ReducerConcat.combineAll([
      prefixes[kind], String(index + 1), "_FLD_CD",
    ])] ??
      Str.empty]).filter((position) => position !== undefined)

const multiset = (positions: ReadonlyArray<FieldingPosition>): string =>
  [...positions].sort().join(",")

const emptyCredits = (): FieldingCredits => ({
  putouts: Arr.empty(), assists: Arr.empty(), errors: Arr.empty(),
})

const combine = (credits: ReadonlyArray<FieldingCredits>): FieldingCredits => ({
  putouts: credits.flatMap((each) => each.putouts),
  assists: credits.flatMap((each) => each.assists),
  errors: credits.flatMap((each) => each.errors),
})

const outCredits = (
  fielders: ReadonlyArray<FieldingPosition>,
): FieldingCredits => ({ ...emptyCredits(), putouts: fielders.slice(-1),
    assists: Arr.dedupe(fielders.slice(0, -1)) })

const creditsForOutcome = (outcome: RunnerOutcome): FieldingCredits =>
  combine(outcome.credits.map((group) => {
    const fielders = group.handlers.map((handler) => handler.position)
    if (hasError(group)) return {
      ...emptyCredits(),
      assists: Arr.dedupe(group.handlers.filter((handler) => !handler.madeError)
        .map((handler) => handler.position)),
      errors: group.handlers.filter((handler) => handler.madeError)
        .map((handler) => handler.position),
    }
    return Predicate.isTagged(outcome, out) ?
      outCredits(fielders) : emptyCredits()
  }))

type Play = typeof BatterPlay.Type | typeof RunnerPlay.Type

const outcomeCredits = (event: Play) => Object.values(event.runners)
  .flatMap((outcome) => Option.isSome(outcome) ?
    [creditsForOutcome(outcome.value)] : Arr.empty())

const batterCredits = (event: typeof BatterPlay.Type): FieldingCredits => {
  if ([batter.ReachedOnError, batter.FoulFlyError, batter.CatchersInterference]
    .some((result) => result === event.result)) {
    return { ...emptyCredits(), errors: event.fielders }
  }
  const outcome = event.runners[batterOrigin]
  if (!batterDefaultsToOut(event.result) || Option.isNone(outcome) ||
    !Predicate.isTagged(outcome.value, out)) return emptyCredits()
  if (outcome.value.credits.some((group) => !hasError(group))) {
    return emptyCredits()
  }
  const catcherDefault = event.result === batter.Strikeout &&
    Arr.isReadonlyArrayEmpty(event.fielders)
  return outCredits(catcherDefault ?
    [FieldingPosition.enums.Catcher] : event.fielders)
}

const partCredits = (event: Play, part: RunnerPlayPart): FieldingCredits => {
  const outcome = Option.flatMap(implicationOf(part), ([origin]) =>
    event.runners[origin])
  return Option.exists(outcome, Predicate.isTagged(out)) ?
    outCredits(part.fielders) : emptyCredits()
}
