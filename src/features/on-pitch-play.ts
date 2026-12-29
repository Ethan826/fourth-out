import { Array as Arr, Equal, HashSet, Match, Option, Result } from "effect"
import { DestinationKind, RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickResultKind, type ClickAnswers, type ClickEntry, type ClickResult,
} from "../domain/click-play.ts"
import type { BatterPlay } from "../domain/events.ts"
import type { LikelyPlace } from "../domain/likely-results.ts"
import type { RunnerButton } from "../domain/on-pitch.ts"
import type { PlayOrder, RunnerOutcome } from "../domain/outcomes.ts"
import { PlayMark } from "../domain/plays.ts"
import type { GameState } from "../domain/state.ts"
import { onPitchPlaces, type ClickPlaces } from "./click-entry.ts"
import { creditsFor, impliesOut, partWithCredits } from "./click-event.ts"
import { fieldingFor, type ClickFielding } from "./click-facts.ts"
import { ordersFor, outcomesFor, unstated } from "./click-outcomes.ts"
import { checkClickPlay, type ClickIdentity } from "./click-play.ts"
import {
  recordedAt, recordedBatter, strikeoutFirst,
} from "./on-pitch-places.ts"
import { batterPlayTerms } from "./play-terms.ts"
import { outsPerHalf } from "./resolve.ts"
import type { Inconsistency } from "./step.ts"

type Recorded = typeof BatterPlay.Type
type Decision = ClickResult<Inconsistency>
const batter = RunnerOrigin.enums.Batter
const kind = ClickResultKind.enums
const twoOuts = 2
const destination = DestinationKind.enums

/**
 * Join a recorded strikeout, walk or pitched intentional walk with an
 * optional runner action. Use the state before the result and after any
 * pitch. Misfits precede step refusals, fielding facts and force questions.
 */
export const playOnPitch = (
  state: GameState, recorded: Recorded, button: Option.Option<RunnerButton>,
  entry: ClickEntry, answers: ClickAnswers, identity: ClickIdentity,
): Decision => onPitchTrial(state, recorded, button, entry, answers, identity)
  .act

/** Check a joined play and expose the trial state before force answers. */
export const onPitchTrial = (
  state: GameState, recorded: Recorded, button: Option.Option<RunnerButton>,
  entry: ClickEntry, answers: ClickAnswers, identity: ClickIdentity,
) => {
  const places = onPitchPlaces(state, button, entry)
  if (Result.isFailure(places)) {
    const act: Decision = { _tag: kind.Misfit, reason: places.failure }
    return { act, after: Option.none<GameState>() }
  }
  const original = recordedAt(state, recorded, identity)
  if (Result.isFailure(original)) {
    const act: Decision = { _tag: kind.Refused, refusal: original.failure }
    return { act, after: Option.none<GameState>() }
  }
  const keepBatter =
    Equal.equals(entry.batter, recordedBatter(original.success))
  const fielding = onPitchFielding(button, entry, places.success, answers,
    keepBatter)
  const build = (force: Option.Option<RunnerOrigin>) => ({
    ...identity, event: joinedEvent(state, recorded, entry, places.success,
      fielding, keepBatter, force),
  })
  return checkClickPlay(state, entry, answers, build, fielding.missing)
}

const onPitchFielding = (
  button: Option.Option<RunnerButton>, entry: ClickEntry, places: ClickPlaces,
  answers: ClickAnswers, keepBatter: boolean,
) => {
  const click = {
    button: Option.getOrElse(button, () => ClickButton.enums.Walk),
    fielders: Arr.empty(),
  }
  const people = keepBatter
    ? Arr.filter(places.people, ([origin]) => origin !== batter) : places.people
  return fieldingFor(click, entry, { ...places, people }, answers)
}

const joinedEvent = (
  state: GameState, recorded: Recorded, entry: ClickEntry, places: ClickPlaces,
  fielding: ClickFielding, keepBatter: boolean,
  force: Option.Option<RunnerOrigin>,
): Recorded => {
  const parts = Arr.flatten(Arr.fromOption(places.parts))
  const play = {
    ...recorded,
    fielders: keepBatter ? recorded.fielders : Arr.empty(),
    marks: joinedMarks(recorded, Arr.length(places.outs)),
    alongside: Arr.map(parts, (part) =>
      partWithCredits(places, fielding, part)),
    runners: unstated,
  }
  const order = ordersFor(state, entry, places, strikeoutFirst(recorded, entry))
  const credits = (origin: RunnerOrigin, place: LikelyPlace) => {
    if (origin === batter && keepBatter) return Arr.empty()
    return creditsFor(fielding, origin, place,
      Arr.some(parts, (part) => impliesOut([origin, place], part)))
  }
  const runners = outcomesFor(state, batterPlayTerms(state, play),
    places, order, credits, force)
  const original = recorded.runners[batter]
  return keepBatter && Option.isSome(original)
    ? { ...play, runners: { ...runners, [batter]: Option.some(orderBatter(
      original.value, order(batter), Option.contains(force, batter),
    )) } }
    : { ...play, runners }
}

const orderBatter = (
  outcome: RunnerOutcome, order: Option.Option<typeof PlayOrder.Type>,
  removeForce: boolean,
): RunnerOutcome =>
  Match.value(outcome).pipe(
    Match.tag(destination.Reached, (each) => each),
    Match.tag(destination.Home, (each) => ({ ...each, order })),
    Match.tag(destination.Out, (each) => ({
      ...each, order,
      forceRemovedAtOut: removeForce
        ? Option.some<true>(true) : each.forceRemovedAtOut,
    })),
    Match.exhaustive,
  )

const joinedMarks = ({ marks }: Recorded, outs: number) => {
  if (outs === outsPerHalf) return HashSet.add(marks, PlayMark.enums.TriplePlay)
  if (outs === twoOuts) return HashSet.add(marks, PlayMark.enums.DoublePlay)
  return marks
}
