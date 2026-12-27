import { Array as Arr, Option, String } from "effect"
import type { Base } from "../../domain/bases.ts"
import type { ExportBatterPlay } from "../../domain/export-records.ts"
import type { FieldingPosition } from "../../domain/positions.ts"
import { digitsOf, originDigits } from "./digits.ts"
import { parenthetical } from "./credits.ts"

type Play = typeof ExportBatterPlay.Type

/** Spell the selected runner outs and the batter's fielders (T09e R2). */
export const writeChain = (
  play: Play, origins: ReadonlyArray<Base>,
): string => {
  const groups = Arr.map(origins, (origin) => fieldersOf(play, origin))
  const runs = Arr.map(groups, (fielders, index) =>
    digitsOf(shorten(previousPutout(groups, index), fielders)))
  const runners = Arr.map(Arr.zip(origins, runs), ([origin, run]) =>
    String.ReducerConcat.combineAll([run, parenthetical(originDigits[origin])]))
  const batter = digitsOf(shorten(
    Option.flatMap(Arr.last(groups), Arr.last), play.fielders))
  return String.ReducerConcat.combineAll(Arr.append(runners, batter))
}

const fieldersOf = (play: Play, origin: Base) =>
  Option.match(play.runners[origin], {
    onNone: () => Arr.empty<FieldingPosition>(),
    onSome: (outcome) => Arr.flatMap(outcome.credits, (group) =>
      Arr.map(group.handlers, (handler) => handler.position)),
  })

const previousPutout = (
  groups: ReadonlyArray<ReadonlyArray<FieldingPosition>>, index: number,
) => Option.flatMap(Arr.last(Arr.take(groups, index)), Arr.last)

/** Keep a lone fielder or a repeat of the previous putout unabridged. */
const shorten = (
  previous: Option.Option<FieldingPosition>,
  fielders: ReadonlyArray<FieldingPosition>,
) => Option.exists(Arr.get(fielders, 1), (second) =>
  Option.exists(previous, (last) => last !== second))
  ? Arr.drop(fielders, 1)
  : fielders
