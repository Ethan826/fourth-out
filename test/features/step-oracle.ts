// A second, plain scorer for the step's property tests, written from the
// rules of design sections 7.7, 8.3 and 8.4 and coordinator rulings 3, 4,
// R1 and R3, not from src/features. It decides only whether an event is
// applied, never which refusal, and keeps the fields the tables show:
// inning, half, outs, bases, score, the batter at the plate and the
// count. Its state is in ./step-oracle-state.ts, what a pitch does in
// ./step-oracle-pitches.ts, and where a play puts each runner in
// ./step-oracle-places.ts.
import { HashSet, Option, Predicate } from "effect"
import {
  GameEventKinds,
  type BatterPlay,
  type GameEvent,
  type RunnerPlay,
} from "../../src/domain/events.ts"
import {
  BatterResults,
  RunnerPlayKinds,
  RunnerPlayTimings,
} from "../../src/domain/plays.ts"
import { observedCount, pitched } from "./step-oracle-pitches.ts"
import {
  ordered,
  placeOf,
  placesAfter,
  played,
  type AwardKind,
} from "./step-oracle-places.ts"
import {
  atBat,
  batterUp,
  freshPlate,
  overIfThree,
  side,
  type Ended,
  type Orders,
  type Plain,
} from "./step-oracle-state.ts"

export {
  batterUp,
  opening,
  type Orders,
  type Plain,
} from "./step-oracle-state.ts"

/** The batter results the oracle scores. */
const scored: ReadonlyArray<string> = [
  BatterResults.Walk,
  BatterResults.IntentionalWalk,
  BatterResults.IntentionalWalkSignaled,
  BatterResults.HitByPitch,
  BatterResults.Strikeout,
]

/** The results each ending admits. */
const admits: Readonly<Record<Ended, ReadonlyArray<string>>> = {
  "": scored,
  ballFour: [BatterResults.Walk, BatterResults.IntentionalWalk],
  strikeThree: [BatterResults.Strikeout],
  batted: [],
  plunked: [BatterResults.HitByPitch],
}

/**
 * Whether the count refuses a result: only once a pitch is recorded, on
 * a known count, a walk needs four balls and a strikeout three strikes.
 */
const countRefuses = (state: Plain, result: string): boolean => {
  if (!state.known || !state.recorded) return false
  const walks =
    result === BatterResults.Walk || result === BatterResults.IntentionalWalk
  if (walks) return state.balls < 4
  return result === BatterResults.Strikeout && state.strikes < 3
}

/** The award kind of a result T04 scores. */
const awardOf = (result: string): AwardKind =>
  result === BatterResults.Walk || result === BatterResults.IntentionalWalk
    ? "live"
    : result === BatterResults.Strikeout
      ? ""
      : "dead"

/** Whether a part is a balk. */
const isBalk = (part: { readonly _tag: string }) =>
  Predicate.isTagged(part, RunnerPlayKinds.Balk)

/** A batter play, or undefined when refused. */
const batterPlayed = (
  state: Plain,
  orders: Orders,
  event: typeof BatterPlay.Type,
): Plain | undefined => {
  const runners = event.runners
  const stated = [
    runners.batter,
    runners.first,
    runners.second,
    runners.third,
  ].map(Option.getOrUndefined)
  if (!scored.includes(event.result)) return undefined
  if (HashSet.size(event.marks) > 0 || stated.some(ordered)) return undefined
  if (event.alongside.some(isBalk)) return undefined
  const batter = batterUp(state, orders)
  if (event.assertedBatter !== batter) return undefined
  if (!admits[state.ended].includes(event.result)) return undefined
  if (countRefuses(state, event.result)) return undefined
  const struckOut = event.result === BatterResults.Strikeout
  const places = placesAfter(
    state,
    stated,
    event.alongside,
    struckOut ? -1 : 1,
    awardOf(event.result),
  )
  const after = places === undefined ? undefined : played(state, places)
  if (after === undefined) return undefined
  const name = (each: string | undefined) => (each === atBat ? batter : each)
  const due: [number, number] = [state.due[0], state.due[1]]
  due[side(state)] = (due[side(state)] + 1) % 9
  return overIfThree(
    freshPlate({
      ...after,
      bases: [name(after.bases[0]), name(after.bases[1]), name(after.bases[2])],
      due,
    }),
  )
}

/** A runner play, or undefined when refused. */
const runnerPlayed = (
  state: Plain,
  event: typeof RunnerPlay.Type,
): Plain | undefined => {
  const runners = event.runners
  const stated = [
    undefined,
    ...[runners.first, runners.second, runners.third].map(
      Option.getOrUndefined,
    ),
  ]
  if (stated.some(ordered)) return undefined
  const onPitch = event.timing === RunnerPlayTimings.OnPitch
  if (onPitch && !state.pitchLast) return undefined
  const kind: AwardKind = event.parts.some(isBalk) ? "onBalk" : ""
  const places = placesAfter(state, stated, event.parts, undefined, kind)
  const after = places === undefined ? undefined : played(state, places)
  return after === undefined
    ? undefined
    : overIfThree({ ...after, pitchLast: false })
}

/** The state after one event, or undefined when the oracle refuses it. */
export const oracleStep = (
  state: Plain,
  orders: Orders,
  event: GameEvent,
): Plain | undefined => {
  if (state.inning > 9 || (state.inning === 9 && !state.top)) return undefined
  const Kinds = GameEventKinds
  if (Predicate.isTagged(event, Kinds.Pitch)) {
    return pitched(state, event.outcome)
  }
  if (Predicate.isTagged(event, Kinds.ObservedCount)) {
    return observedCount(state, event)
  }
  if (Predicate.isTagged(event, Kinds.PickoffThrow)) {
    return { ...state, pitchLast: false }
  }
  if (Predicate.isTagged(event, Kinds.Comment)) return state
  if (Predicate.isTagged(event, Kinds.ResponsibilityOverride)) {
    const empty = state.bases[placeOf(event.base) - 1] === undefined
    return empty ? undefined : state
  }
  if (Predicate.isTagged(event, Kinds.RunnerPlay)) {
    return runnerPlayed(state, event)
  }
  if (Predicate.isTagged(event, Kinds.BatterPlay)) {
    return batterPlayed(state, orders, event)
  }
  return undefined
}

/** The fields the step's view shows, from the oracle's state. */
export const oracleView = (state: Plain, orders: Orders) => ({
  inn: `${state.top ? "T" : "B"}${String(state.inning)}`,
  out: state.outs,
  bases: state.bases.map((each) => each ?? "-").join(" "),
  score: `${String(state.score[0])}-${String(state.score[1])}`,
  due: batterUp(state, orders),
  count: state.known
    ? `${String(state.balls)}-${String(state.strikes)}`
    : "?",
})
