import { Array as Arr, Equal, Match, Option, Struct } from "effect"
import { RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import type { BatterPlayDivergence } from "../domain/divergence.ts"
import type { ClickEntry, PlayClick } from "../domain/click-play.ts"
import {
  GameEventKind, type BatterPlay, type RunnerPlay,
} from "../domain/events.ts"
import type { LikelyPlace } from "../domain/likely-results.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import { BattedBall } from "../domain/play-records.ts"
import { BattedBallType, BatterResult } from "../domain/plays.ts"
import { implicationOf, type RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import type { ClickPlaces, Participant } from "./click-entry.ts"
import { creditGroup, type ClickFielding } from "./click-facts.ts"
import { marksFor } from "./click-marks.ts"
import {
  batterOutAtFirst, isOutButton, tableOutChain,
} from "./click-out-fielders.ts"
import {
  destinationFor, ordersFor, outcomesFor, unstated,
} from "./click-outcomes.ts"
import { timingFor } from "./click-parts.ts"
import { usualResult } from "./click-usual.ts"
import { isOut } from "./places.ts"
import { batterPlayTerms, runnerPlayTerms } from "./play-terms.ts"

const button = ClickButton.enums
const result = BatterResult.enums
const ball = BattedBallType.enums
const batter = RunnerOrigin.enums.Batter
type Credits = RunnerOutcome["credits"]

/** Assemble a play with its credits and any force removal at an out. */
export const eventFor = (
  state: GameState, click: PlayClick, entry: ClickEntry, places: ClickPlaces,
  fielding: ClickFielding, force: Option.Option<RunnerOrigin>,
  divergence: Option.Option<typeof BatterPlayDivergence.Type>,
): typeof BatterPlay.Type | typeof RunnerPlay.Type =>
  Option.match(places.parts, {
    onNone: () =>
      batterEvent(state, click, entry, places, fielding, force, divergence),
    onSome: (parts) =>
      runnerEvent(state, entry, places, parts, fielding, force),
  })

const batterEvent = (
  state: GameState, click: PlayClick, entry: ClickEntry, places: ClickPlaces,
  fielding: ClickFielding, force: Option.Option<RunnerOrigin>,
  divergence: Option.Option<typeof BatterPlayDivergence.Type>,
): typeof BatterPlay.Type => {
  const coversBatter = isOutButton(click.button) ||
    click.button === button.Strikeout
  const atFirst = coversBatter &&
    batterOutAtFirst(entry.batter)
  const play: typeof BatterPlay.Type = {
    _tag: GameEventKind.enums.BatterPlay,
    assertedBatter: state.plateAppearance.batter,
    result: batterResult(click.button, fielding),
    fielders: batterFielders(click, places, fielding, atFirst),
    battedBall: battedBall(click.button),
    marks: marksFor(state, click, entry, places),
    alongside: Arr.empty(),
    divergence,
    runners: unstated,
  }
  const chain = isOutButton(click.button) ? tableOutChain(entry) : Arr.empty()
  const order = ordersFor(state, entry, places, chain)
  const credits = batterCredits(click.button, fielding, atFirst)
  return { ...play, runners: outcomesFor(state, batterPlayTerms(state, play),
    places, order, credits, force) }
}

const batterResult = (selected: ClickButton, { mainError }: ClickFielding) =>
  Match.value(selected).pipe(
    Match.when(button.Single, () => result.Single),
    Match.when(button.Double, () => result.Double),
    Match.when(button.Triple, () => result.Triple),
    Match.when(button.FieldersChoice, () => result.FieldersChoice),
    Match.when(button.Error, () => Option.exists(mainError, singleFielder)
      ? result.ReachedOnError : result.FieldedOut),
    Match.orElse(() =>
      Option.getOrElse(usualResult(selected), () => result.FieldedOut)),
  )

const battedBall = (selected: ClickButton) =>
  Match.value(selected).pipe(
    Match.when(button.Ground, () => Option.some(ball.Ground)),
    Match.when(button.Fly, () => Option.some(ball.Fly)),
    Match.when(button.Line, () => Option.some(ball.Line)),
    Match.when(button.Pop, () => Option.some(ball.Pop)),
    Match.when(button.Bunt, () => Option.some(ball.GroundBunt)),
    Match.orElse(() => Option.none()),
    Option.flatMap((type) => BattedBall.makeOption({
      type: Option.some(type), location: Option.none(),
    })),
  )

const singleFielder = (fielders: ReadonlyArray<unknown>) =>
  Arr.length(fielders) === 1

const batterFielders = (
  click: PlayClick, places: ClickPlaces, fielding: ClickFielding,
  atFirst: boolean,
) => {
  if (click.button === button.Strikeout) {
    return atFirst ? click.fielders : Arr.empty()
  }
  if (atFirst) return fielding.outAt(batter)
  const madeRunnerOut = (origin: RunnerOrigin) =>
    origin !== batter && fielding.clickedFor(origin)
  return Match.value(click.button).pipe(
    Match.whenOr(
      button.Error, button.CatchersInterference, button.DroppedFoulFly,
      () => Option.getOrElse(
        Option.filter(fielding.mainError, singleFielder), Arr.empty),
    ),
    Match.whenOr(button.Walk, button.HitByPitch, button.IntentionalWalkSignaled,
      () => Arr.empty()),
    Match.when(isOutButton, () => Arr.some(places.outs, madeRunnerOut)
      ? Arr.empty() : click.fielders),
    Match.orElse(() => Arr.take(click.fielders, 1)),
  )
}

const batterCredits = (
  selected: ClickButton, fielding: ClickFielding, atFirst: boolean,
) =>
  (origin: RunnerOrigin, place: LikelyPlace): Credits => {
    const hasMainGroup = (fielders: ReadonlyArray<unknown>) =>
      place.retired || !singleFielder(fielders)
    const main = origin === batter && selected === button.Error
      ? Option.map(Option.filter(fielding.mainError, hasMainGroup),
        (fielders) => creditGroup(fielders, true))
      : Option.none()
    return Arr.appendAll(Arr.fromOption(main),
      creditsFor(fielding, origin, place, atFirst && origin === batter))
  }

const runnerEvent = (
  state: GameState, entry: ClickEntry, places: ClickPlaces,
  parts: Arr.NonEmptyReadonlyArray<RunnerPlayPart>, fielding: ClickFielding,
  force: Option.Option<RunnerOrigin>,
): typeof RunnerPlay.Type => {
  const creditPart = (part: RunnerPlayPart) =>
    partWithCredits(places, fielding, part)
  const credited = Arr.map(parts, creditPart)
  const play: typeof RunnerPlay.Type = {
    _tag: GameEventKind.enums.RunnerPlay,
    parts: credited,
    timing: timingFor(state, Arr.headNonEmpty(credited)),
    runners: withoutBatter(unstated),
  }
  const order = ordersFor(state, entry, places, Arr.empty())
  const credits = (origin: RunnerOrigin, place: LikelyPlace) =>
    creditsFor(fielding, origin, place,
      Arr.some(parts, (part) => impliesOut([origin, place], part)))
  const outcomes = outcomesFor(state, runnerPlayTerms(state, play),
    places, order, credits, force)
  return { ...play, runners: withoutBatter(outcomes) }
}

const withoutBatter = (runners: typeof unstated) =>
  Struct.omit(runners, [batter])

/** Whether a part supplies this participant's out at the same base. */
export const impliesOut = (
  [origin, place]: Participant, part: RunnerPlayPart,
) =>
  Option.exists(implicationOf(part), ([source, end]) =>
    origin === source && isOut(end) && Equal.equals(end, destinationFor(place)))

/** Give the part its fielders when it supplies the participant's out. */
export const partWithCredits = (
  places: ClickPlaces, fielding: ClickFielding, part: RunnerPlayPart,
): RunnerPlayPart => {
  const eligible = (each: Participant) => impliesOut(each, part)
  const participant = Arr.findFirst(places.people, eligible)
  return Option.match(participant, {
    onNone: () => part,
    onSome: ([origin]) => ({ ...part, fielders: fielding.outAt(origin) }),
  })
}

/** Credits for an error and for an out not already credited elsewhere. */
export const creditsFor = (
  fielding: ClickFielding, origin: RunnerOrigin, place: LikelyPlace,
  outSpokenFor: boolean,
): Credits => {
  const error = place.onError
    ? Option.some(creditGroup(fielding.errorAt(origin), true)) : Option.none()
  const out = place.retired && !outSpokenFor
    ? Option.some(creditGroup(fielding.outAt(origin), false)) : Option.none()
  return Arr.getSomes([error, out])
}
