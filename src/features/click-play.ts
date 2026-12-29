import { Array as Arr, Option, Predicate, Result } from "effect"
import { DestinationKind, type RunnerOrigin } from "../domain/bases.ts"
import type { BatterPlayDivergence } from "../domain/divergence.ts"
import type { EventIdentity } from "../domain/effective.ts"
import {
  ClickEntryKind, ClickResultKind, type ClickAnswers, type ClickEntry,
  type ClickEvent, type ClickResult, type PlayClick,
} from "../domain/click-play.ts"
import { ThirdOutKind } from "../domain/plays.ts"
import type { Resolution } from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import { clickPlaces, type ClickPlaces } from "./click-entry.ts"
import { eventFor } from "./click-event.ts"
import {
  fieldingFor, participantAnswer, type ClickFielding,
} from "./click-facts.ts"
import { originOrder } from "./places.ts"
import { step, type Inconsistency } from "./step.ts"

type Decision = ClickResult<Inconsistency>
/** The caller's event reference and its nonempty version history. */
export type ClickIdentity = EventIdentity
const kind = ClickResultKind.enums

/**
 * Make the effective play for a click and entry. Entry misfits precede the
 * step's refusal, then missing fielders and any force question. A returned
 * event contains only supplied or inferred fielding credits.
 */
export const playFor = (
  state: GameState, click: PlayClick, entry: ClickEntry,
  answers: ClickAnswers, identity: ClickIdentity,
): Decision =>
  playWithDivergence(state, click, entry, answers, identity, Option.none())

/** Check the entry and play with any short-count mark the scorer supplied. */
export const playWithDivergence = (
  state: GameState, click: PlayClick, entry: ClickEntry,
  answers: ClickAnswers, identity: ClickIdentity,
  divergence: Option.Option<typeof BatterPlayDivergence.Type>,
): Decision => {
  const checked = clickPlaces(state, click.button, entry)
  if (Result.isFailure(checked)) {
    return { _tag: kind.Misfit, reason: checked.failure }
  }
  return checkedPlay(
    state, click, entry, checked.success, answers, identity, divergence,
  )
}

const checkedPlay = (
  state: GameState, rawClick: PlayClick, entry: ClickEntry, places: ClickPlaces,
  answers: ClickAnswers, identity: ClickIdentity,
  divergence: Option.Option<typeof BatterPlayDivergence.Type>,
): Decision => {
  const click = { ...rawClick, fielders: Arr.dedupeAdjacent(rawClick.fielders) }
  const fielding = fieldingFor(click, entry, places, answers)
  const withForce = (force: Option.Option<RunnerOrigin>): ClickEvent => ({
    ...identity,
    event: eventFor(state, click, entry, places, fielding, force, divergence),
  })
  return checkClickPlay(state, entry, answers, withForce, fielding.missing)
    .act
}

/** Check a built play and retain its trial state even if facts are missing. */
export const checkClickPlay = (
  state: GameState, entry: ClickEntry, answers: ClickAnswers,
  withForce: (force: Option.Option<RunnerOrigin>) => ClickEvent,
  missing: ClickFielding["missing"],
) => {
  const play = withForce(Option.none())
  const applied = step(state, play)
  if (Result.isFailure(applied)) {
    const act: Decision = { _tag: kind.Refused, refusal: applied.failure }
    return { act, after: Option.none<GameState>() }
  }
  const act = checkedDecision(state, entry, answers, withForce, play,
    applied.success.resolution, missing)
  return { act, after: Option.some(applied.success.after) }
}

const checkedDecision = (
  state: GameState, entry: ClickEntry, answers: ClickAnswers,
  withForce: (force: Option.Option<RunnerOrigin>) => ClickEvent,
  play: ClickEvent, resolution: Option.Option<Resolution>,
  missing: ClickFielding["missing"],
): Decision => {
  const uncounted = uncountedRuns(resolution)
  if (Arr.isReadonlyArrayNonEmpty(missing)) {
    return { _tag: kind.Missing, facts: missing, uncounted }
  }
  const ready = { _tag: kind.Ready, play, uncounted }
  return Predicate.isTagged(entry, ClickEntryKind.enums.HandSet)
    ? forceDecision(state, answers, withForce, resolution, ready) : ready
}

const crossesWithCount = (
  resolution: Option.Option<Resolution>, origin: RunnerOrigin, counted: boolean,
) => Option.exists(resolution, ({ play }) =>
  Option.exists(play.outcomes[origin], ({ destination }) =>
    Predicate.isTagged(destination, DestinationKind.enums.Home) &&
    destination.counted === counted))

const uncountedRuns = (resolution: Option.Option<Resolution>) =>
  Arr.filter(Arr.reverse(originOrder), (origin) =>
    crossesWithCount(resolution, origin, false))

type Ready = Extract<Decision, { readonly _tag: typeof kind.Ready }>

const forceDecision = (
  state: GameState, answers: ClickAnswers,
  withForce: (force: Option.Option<RunnerOrigin>) => ClickEvent,
  resolution: Option.Option<Resolution>, ready: Ready,
): Decision => {
  if (Arr.isReadonlyArrayEmpty(ready.uncounted)) return ready
  const origin = forcedThirdOut(resolution)
  if (Option.isNone(origin)) return ready
  const revised = withForce(origin)
  const improved = restoredRuns(ready.uncounted, step(state, revised))
  if (Option.isNone(improved)) return ready
  const answer = Option.flatMap(participantAnswer(answers, origin.value),
    ({ forceHeld }) => forceHeld)
  return Option.match(answer, {
    onNone: (): Decision => ({ _tag: kind.Force, origin: origin.value }),
    onSome: (held): Decision => held ? ready :
      { _tag: kind.Ready, play: revised, uncounted: improved.value },
  })
}

/** Uncounted crossings after a successful trial that restores a run. */
export const restoredRuns = (
  before: ReadonlyArray<RunnerOrigin>, trial: ReturnType<typeof step>,
): Option.Option<ReadonlyArray<RunnerOrigin>> => {
  if (Result.isFailure(trial)) return Option.none()
  const resolution = trial.success.resolution
  const countsAgain = (each: RunnerOrigin) =>
    crossesWithCount(resolution, each, true)
  return Arr.some(before, countsAgain)
    ? Option.some(uncountedRuns(resolution)) : Option.none()
}

const forcedThirdOut = (resolution: Option.Option<Resolution>) =>
  Option.gen(function* () {
    const { thirdOut } = yield* resolution
    const third = yield* thirdOut
    const force = Option.contains(third.kind, ThirdOutKind.enums.Force) ||
      Option.contains(third.kind, ThirdOutKind.enums.BatterBeforeFirst)
    return yield* force ? third.origin : Option.none()
  })
