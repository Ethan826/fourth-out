// A second, plain scorer for the step's property tests, written from the
// rules of design sections 7.6, 7.7, 8.3 and 8.4, task rulings 1 to 9,
// coordinator rulings 3, 4, R1 and R3, and the owner's ruling R3 on a
// strikeout's batter (OBR rules 5.05(a)(2) and 5.08(a)), not from
// src/features. It
// decides only whether an event is applied, never which refusal, and
// keeps the fields the tables show: inning, half, outs, bases, score,
// the batter at the plate and the count; and for a play each runner's
// destination, which crossings count, and the third out. Its state is in
// ./step-oracle-state.ts, what a pitch does in ./step-oracle-pitches.ts,
// the batter's default and each award in ./step-oracle-awards.ts, where
// a play puts each runner in ./step-oracle-places.ts, and its outs,
// orders and third out in ./step-oracle-outs.ts.
import { Option, Predicate } from "effect"
import {
  GameEventKind,
  type BatterPlay,
  type GameEvent,
  type RunnerPlay,
} from "../../src/domain/events.ts"
import {
  BatterResult,
  RunnerPlayKind,
  RunnerPlayTiming,
} from "../../src/domain/plays.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import {
  awardOf,
  batterDefault,
  heldAtPitch,
} from "./step-oracle-awards.ts"
import { readOuts } from "./step-oracle-outs.ts"
import { mayNotRun, observedCount, pitched } from "./step-oracle-pitches.ts"
import {
  noAward,
  placeOf,
  placesAfter,
  placesHold,
  played,
  type AwardRule,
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

const R = BatterResult.enums

/** The results each ending admits; "" admits every result. */
const admits: Readonly<Record<Exclude<Ended, "">, ReadonlyArray<string>>> = {
  ballFour: [R.Walk, R.IntentionalWalk],
  strikeThree: [R.Strikeout],
  batted: [
    R.FieldedOut,
    R.Single,
    R.Double,
    R.Triple,
    R.HomeRun,
    R.GroundRuleDouble,
    R.ReachedOnError,
    R.FieldersChoice,
  ],
  plunked: [R.HitByPitch],
}

/**
 * Whether the count refuses a result: only once a pitch is recorded, on
 * a known count, a walk needs four balls and a strikeout three strikes.
 */
const countRefuses = (state: Plain, result: string): boolean => {
  if (!state.known || !state.recorded) return false
  const walks = result === R.Walk || result === R.IntentionalWalk
  if (walks) return state.balls < 4
  return result === R.Strikeout && state.strikes < 3
}

/** Whether a part is a balk. */
const isBalk = (part: { readonly _tag: string }) =>
  Predicate.isTagged(part, RunnerPlayKind.enums.Balk)

/** The outcomes a play states, the batter first. */
const statedOf = (runners: {
  readonly first: Option.Option<RunnerOutcome>
  readonly second: Option.Option<RunnerOutcome>
  readonly third: Option.Option<RunnerOutcome>
}) =>
  [runners.first, runners.second, runners.third].map(Option.getOrUndefined)

/** A batter play, or undefined when refused. */
const batterPlayed = (
  state: Plain,
  orders: Orders,
  event: typeof BatterPlay.Type,
): Plain | undefined => {
  const result = event.result
  const marks = [...event.marks]
  const stated = [
    Option.getOrUndefined(event.runners.batter),
    ...statedOf(event.runners),
  ]
  if (event.alongside.some(isBalk)) return undefined
  const keepsBatter = result === R.FoulFlyError
  if (keepsBatter && stated[0] !== undefined) return undefined
  const batter = batterUp(state, orders)
  if (event.assertedBatter !== batter) return undefined
  if (state.ended !== "" && !admits[state.ended].includes(result)) {
    return undefined
  }
  if (countRefuses(state, result)) return undefined
  if (result === R.Strikeout && mayNotRun(state, stated[0])) return undefined
  const rule = awardOf(result, marks, heldAtPitch(state))
  const places = placesAfter(
    state,
    stated,
    event.alongside,
    batterDefault(result),
    rule,
  )
  if (places === undefined || !placesHold(state, places)) return undefined
  const reading = readOuts({
    places,
    stated,
    outsBefore: state.outs,
    struckOut: result === R.Strikeout,
    occupied: state.bases.map((each) => each !== undefined),
    marks,
  })
  if (reading === undefined) return undefined
  const after = played(state, places, reading.counts)
  const play = { codes: reading.codes, thirdOut: reading.thirdOut }
  if (keepsBatter) {
    return overIfThree({
      ...after, pitchLast: false, strikeUnseen: false, ended: "", play,
    })
  }
  const name = (each: string | undefined) => (each === atBat ? batter : each)
  const due: [number, number] = [state.due[0], state.due[1]]
  due[side(state)] = (due[side(state)] + 1) % 9
  return {
    ...overIfThree(
      freshPlate({
        ...after,
        bases: [
          name(after.bases[0]),
          name(after.bases[1]),
          name(after.bases[2]),
        ],
        due,
      }),
    ),
    play,
  }
}

/** A runner play, or undefined when refused. */
const runnerPlayed = (
  state: Plain,
  event: typeof RunnerPlay.Type,
): Plain | undefined => {
  const stated = [undefined, ...statedOf(event.runners)]
  const onPitch = event.timing === RunnerPlayTiming.enums.OnPitch
  if (onPitch && !state.pitchLast) return undefined
  const rule: AwardRule = event.parts.some(isBalk)
    ? { kind: "onBalk", runner: (origin) => origin + 1 }
    : noAward
  const places = placesAfter(state, stated, event.parts, undefined, rule)
  if (places === undefined || !placesHold(state, places)) return undefined
  const reading = readOuts({
    places,
    stated,
    outsBefore: state.outs,
    struckOut: false,
    occupied: state.bases.map((each) => each !== undefined),
    marks: [],
  })
  if (reading === undefined) return undefined
  const after = played(state, places, reading.counts)
  const play = { codes: reading.codes, thirdOut: reading.thirdOut }
  return { ...overIfThree({ ...after, pitchLast: false }), play }
}

/** The state after one event, or undefined when the oracle refuses it. */
export const oracleStep = (
  state: Plain,
  orders: Orders,
  event: GameEvent,
): Plain | undefined => {
  if (state.inning > 9 || (state.inning === 9 && !state.top)) return undefined
  const Kinds = GameEventKind.enums
  const plain = { ...state, play: undefined }
  if (Predicate.isTagged(event, Kinds.Pitch)) {
    return pitched(plain, event.outcome)
  }
  if (Predicate.isTagged(event, Kinds.ObservedCount)) {
    return observedCount(plain, event)
  }
  if (Predicate.isTagged(event, Kinds.PickoffThrow)) {
    return { ...plain, pitchLast: false }
  }
  if (Predicate.isTagged(event, Kinds.Comment)) return plain
  if (Predicate.isTagged(event, Kinds.ResponsibilityOverride)) {
    const empty = state.bases[placeOf(event.base) - 1] === undefined
    return empty ? undefined : plain
  }
  if (Predicate.isTagged(event, Kinds.RunnerPlay)) {
    return runnerPlayed(plain, event)
  }
  if (Predicate.isTagged(event, Kinds.BatterPlay)) {
    return batterPlayed(plain, orders, event)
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
