import { Array as Arr, Match, Result } from "effect"
import { RunnerPlayKind } from "../../domain/plays.ts"
import type { RunnerPlayPart } from "../../domain/runner-parts.ts"
import { baseDigits, digitsOf } from "./digits.ts"
import {
  MissingRunnerFielders, refuse, UnexpectedRunnerFielders, type Written,
} from "./errors.ts"

const kinds = RunnerPlayKind.enums

/** Parenthesize a group of Retrosheet field text. */
export const parenthetical = (text: string) => `(${text})`

/** Spell one runner part, requiring or refusing fielders by its syntax. */
export const writePart = (
  part: RunnerPlayPart, recordIndex: number, field: string,
): Written => {
  const uncredited = (token: string): Written =>
    Arr.isReadonlyArrayEmpty(part.fielders)
      ? Result.succeed(token)
      : refuse(UnexpectedRunnerFielders, recordIndex, `${field}.fielders`,
        "This runner part has no fielder syntax")
  const credited = (token: string): Written =>
    Arr.isReadonlyArrayEmpty(part.fielders)
      ? refuse(MissingRunnerFielders, recordIndex, `${field}.fielders`,
        "This runner part needs a fielder")
      : Result.succeed(token + parenthetical(digitsOf(part.fielders)))
  return Match.valueTags(part, {
    [kinds.StolenBase]: (item) => uncredited("SB" + baseDigits[item.base]),
    [kinds.CaughtStealing]: (item) => credited("CS" + baseDigits[item.base]),
    [kinds.PickoffCaughtStealing]: (item) =>
      credited("POCS" + baseDigits[item.base]),
    [kinds.Pickoff]: (item) => credited("PO" + baseDigits[item.base]),
    [kinds.WildPitch]: () => uncredited("WP"),
    [kinds.PassedBall]: () => uncredited("PB"),
    [kinds.Balk]: () => uncredited("BK"),
    [kinds.DefensiveIndifference]: () => uncredited("DI"),
    [kinds.OtherAdvance]: () => uncredited("OA"),
  })
}

/** Write parts in their stated order, separated by semicolons. */
export const writeParts = (
  parts: ReadonlyArray<RunnerPlayPart>, recordIndex: number, field: string,
): Written => {
  const write = (part: RunnerPlayPart, index: number) =>
    writePart(part, recordIndex, `${field}[${String(index)}]`)
  return Result.map(Result.all(Arr.map(parts, write)), Arr.join(";"))
}
