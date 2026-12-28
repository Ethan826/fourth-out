import { Array as Arr, HashSet, Match, Option } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import type { ClickEntry, PlayClick } from "../domain/click-play.ts"
import { PlayButton } from "../domain/likely-results.ts"
import { PlayMark } from "../domain/plays.ts"
import { FieldingPosition } from "../domain/positions.ts"
import type { GameState } from "../domain/state.ts"
import type { ClickPlaces, Participant } from "./click-entry.ts"
import {
  isGroundButton, isOutButton, tableOutChain,
} from "./click-out-fielders.ts"
import { byDistance, reachedAt } from "./places.ts"
import { destinationFor } from "./click-outcomes.ts"
import { outsPerHalf } from "./resolve.ts"

const button = PlayButton.enums
const mark = PlayMark.enums
const batter = RunnerOrigin.enums.Batter
const twoOuts = 2
const position = FieldingPosition.enums

/** The mark for the outs and any sacrifice indicated by a ball in play. */
export const marksFor = (
  state: GameState, click: PlayClick, entry: ClickEntry, places: ClickPlaces,
): HashSet.HashSet<PlayMark> =>
  HashSet.fromIterable(Arr.getSomes([
    outMark(click, entry, places.outs),
    sacrifice(state, click, places),
    click.button === ClickButton.enums.InsideTheParkHomeRun
      ? Option.some(mark.InsideTheParkHomeRun) : Option.none(),
  ]))

const outMark = (
  click: PlayClick, entry: ClickEntry, outs: ReadonlyArray<RunnerOrigin>,
): Option.Option<PlayMark> => {
  const count = Arr.length(outs)
  const hasChain = isOutButton(click.button) &&
    Arr.isReadonlyArrayNonEmpty(click.fielders)
  const chain = hasChain ? tableOutChain(entry) : Arr.empty()
  if (count === outsPerHalf) return Option.some(mark.TriplePlay)
  if (count === twoOuts) return Option.some(doublePlayMark(click.button, chain))
  const runnerOut = count === 1 && !Arr.contains(outs, batter)
  return runnerOut && Arr.isReadonlyArrayNonEmpty(chain)
    ? Option.some(mark.ForceOut) : Option.none()
}

const doublePlayMark = (
  selected: ClickButton, chain: ReadonlyArray<RunnerOrigin>,
) =>
  Match.value(selected).pipe(
    Match.when(button.Line, () => mark.LinedIntoDoublePlay),
    Match.when(isGroundButton, () => Arr.length(chain) === twoOuts
      ? mark.GroundedIntoDoublePlay : mark.DoublePlay),
    Match.orElse(() => mark.DoublePlay),
  )

const sacrifice = (
  state: GameState, click: PlayClick, { people, outs }: ClickPlaces,
): Option.Option<PlayMark> => {
  if (state.outs >= twoOuts) return Option.none()
  return Match.value(click.button).pipe(
    Match.whenOr(button.Fly, button.Line, () =>
      Option.exists(Arr.head(click.fielders), isOutfielder) &&
        Arr.some(people, scoresFromThird)
        ? Option.some(mark.SacrificeFly) : Option.none()),
    Match.when(button.Bunt, () =>
      Arr.length(outs) === 1 && Arr.contains(outs, batter) &&
        Arr.some(people, runnerAdvances)
        ? Option.some(mark.SacrificeHit) : Option.none()),
    Match.orElse(() => Option.none()),
  )
}

const isOutfielder = (each: FieldingPosition) =>
  each === position.LeftField ||
  each === position.CenterField || each === position.RightField

const scoresFromThird = ([origin, place]: Participant) =>
  origin === Base.enums.Third &&
  place.base === PlateBase.enums.HomePlate && !place.retired

const runnerAdvances = ([origin, place]: Participant) =>
  origin !== batter && !place.retired &&
  byDistance(destinationFor(place), reachedAt(origin)) > 0
