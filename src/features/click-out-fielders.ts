import { Array as Arr, HashMap, Match, Option, Predicate, Schema } from "effect"
import { Base, RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickEntryKind, type ClickEntry, type PlayClick,
} from "../domain/click-play.ts"
import { PlayButton, type LikelyPlace } from "../domain/likely-results.ts"
import { FieldingPosition } from "../domain/positions.ts"

const button = PlayButton.enums
const batter = RunnerOrigin.enums.Batter
const doublePlayOuts = 2
const isTableButton = Schema.is(PlayButton)

/** Whether the button describes a batted ball fielded for an out. */
export const isOutButton = (selected: ClickButton): boolean =>
  isGroundButton(selected) || isAirButton(selected)

/** Whether the button describes a ground ball, including a bunt. */
export const isGroundButton = (selected: ClickButton): boolean =>
  selected === button.Ground || selected === button.Bunt

const isAirButton = (selected: ClickButton): boolean =>
  selected === button.Fly || selected === button.Line || selected === button.Pop

/** Whether the batter's listed destination is an out at first. */
export const batterOutAtFirst = (place: Option.Option<LikelyPlace>): boolean =>
  Option.exists(place, ({ base, retired }) =>
    retired && base === Base.enums.First)

/** The outs a table entry assigns to its out button, even before fielders. */
export const tableOutChain = (
  entry: ClickEntry,
): ReadonlyArray<RunnerOrigin> => {
  if (Predicate.isTagged(entry, ClickEntryKind.enums.HandSet)) {
    return Arr.empty()
  }
  if (Arr.isReadonlyArrayNonEmpty(entry.outOrder)) return entry.outOrder
  return batterOutAtFirst(entry.batter) ? [batter] : Arr.empty()
}

/** The clicked credits indexed by the origin of each covered out. */
export const clickedOutFielders = (
  click: PlayClick, entry: ClickEntry, outs: ReadonlyArray<RunnerOrigin>,
): HashMap.HashMap<RunnerOrigin, ReadonlyArray<FieldingPosition>> => {
  if (click.button === ClickButton.enums.Strikeout &&
    batterOutAtFirst(entry.batter)) {
    const fielders = Arr.isReadonlyArrayEmpty(click.fielders)
      ? [FieldingPosition.enums.Catcher] : click.fielders
    return HashMap.make([batter, fielders])
  }
  const covered = coveredOuts(click, entry, outs)
  return HashMap.fromIterable(Arr.zip(covered, splitFielders(click, covered)))
}

const coveredOuts = (
  click: PlayClick, entry: ClickEntry, outs: ReadonlyArray<RunnerOrigin>,
): ReadonlyArray<RunnerOrigin> => {
  const hasOneOut = Arr.length(outs) === 1
  const batterOnly = hasOneOut && Arr.contains(outs, batter)
  return Match.value(click.button).pipe(
    Match.when(button.Error, () => Arr.empty()),
    Match.when((selected) => !isTableButton(selected), () => Arr.empty()),
    Match.when(isOutButton, () =>
      Predicate.isTagged(entry, ClickEntryKind.enums.Table)
        ? tableOutChain(entry) : batterOnly ? outs : Arr.empty()),
    Match.orElse(() =>
      hasOneOut && Arr.length(click.fielders) > 1 &&
      (Predicate.isTagged(entry, ClickEntryKind.enums.Table) || batterOnly)
        ? outs : Arr.empty()),
  )
}

/** Divide one chain of fielders among successive outs, sharing the pivot. */
const splitFielders = (
  click: PlayClick, outs: ReadonlyArray<RunnerOrigin>,
): ReadonlyArray<ReadonlyArray<FieldingPosition>> => {
  const count = Arr.length(outs)
  const firstLength = firstOutLength(click, outs)
  const fieldersFor = (_origin: RunnerOrigin, index: number) => {
    if (index === 0) return count === 1
      ? click.fielders : Arr.take(click.fielders, firstLength)
    const start = Math.min(firstLength + index - doublePlayOuts,
      Arr.length(click.fielders) - 1)
    const remaining = Arr.drop(click.fielders, Math.max(0, start))
    return index === count - 1 ? remaining : Arr.take(remaining, doublePlayOuts)
  }
  return Arr.map(outs, fieldersFor)
}

const firstOutLength = (
  click: PlayClick, outs: ReadonlyArray<RunnerOrigin>,
) => {
  const count = Arr.length(outs)
  const fielders = Arr.length(click.fielders)
  const usual = Math.max(1, fielders - count + 1)
  if (count < doublePlayOuts || !Option.contains(Arr.head(outs), batter)) {
    return usual
  }
  if (isAirButton(click.button)) return 1
  return isGroundButton(click.button) && count === doublePlayOuts
    ? firstBasemanLength(click.fielders, usual) : usual
}

const firstBasemanLength = (
  fielders: ReadonlyArray<FieldingPosition>, fallback: number,
): number => {
  const firstBaseman = (each: FieldingPosition) =>
    each === FieldingPosition.enums.FirstBase
  const earlierThanLast = (index: number) => index < Arr.length(fielders) - 1
  const throughFirst = (index: number) => index + 1
  return Arr.findFirstIndex(fielders, firstBaseman).pipe(
    Option.filter(earlierThanLast),
    Option.map(throughFirst),
    Option.getOrElse(() => fallback),
  )
}
