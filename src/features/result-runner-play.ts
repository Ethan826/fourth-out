import { Array as Arr, Match, Option, Order, Result } from "effect"
import { Base, DestinationKind } from "../domain/bases.ts"
import { GameEventKind, type RunnerPlay } from "../domain/events.ts"
import {
  PlayOrder, type RunnerOutcome, type RunnerPlayOutcomes,
} from "../domain/outcomes.ts"
import { RunnerPlayTiming } from "../domain/plays.ts"
import type { RecordedResult } from "../domain/result-menu.ts"
import { sameSituation } from "../domain/situation.ts"
import { timingFor } from "./click-parts.ts"
import { baseOrder } from "./places.ts"
import { statedOrder } from "./play-order.ts"
import { step, type Inconsistency } from "./step.ts"

type KeptPlay = typeof RunnerPlay.Type
const timing = RunnerPlayTiming.enums
const destination = DestinationKind.enums

/**
 * “Backing out”, December 29 addition. Keep all alongside parts without
 * the batter. Use between-pitches timing if any part needs it. Renumber
 * orders from one and clear forceRemovedAtOut. Try the play at the
 * recorded result's reference. Return none for no parts or no change
 * to the situation, and pass back any step refusal unchanged.
 */
export const runnerPlayAfterContinuation = (
  { before, play }: RecordedResult,
): Result.Result<Option.Option<KeptPlay>, Inconsistency> => {
  const { alongside, runners } = play.event
  if (!Arr.isReadonlyArrayNonEmpty(alongside)) {
    return Result.succeed(Option.none())
  }
  const betweenPitches = Arr.some(alongside,
    (part) => timingFor(before, part) === timing.BetweenPitches)
  const event: KeptPlay = {
    _tag: GameEventKind.enums.RunnerPlay, parts: alongside,
    timing: betweenPitches ? timing.BetweenPitches : timing.OnPitch,
    runners: renumber(runners),
  }
  return Result.map(step(before, { ...play, event }), ({ after }) =>
    sameSituation(before, after) ? Option.none() : Option.some(event))
}

const renumber = (runners: RunnerPlayOutcomes): RunnerPlayOutcomes => {
  const orders = Arr.sort(Arr.getSomes(Arr.map(baseOrder, (base) =>
    Option.flatMap(runners[base], statedOrder))), Order.Number)
  const atBase = (base: Base) => Option.map(runners[base], renumbered(orders))
  return {
    [Base.enums.First]: atBase(Base.enums.First),
    [Base.enums.Second]: atBase(Base.enums.Second),
    [Base.enums.Third]: atBase(Base.enums.Third),
  }
}

const renumbered = (orders: ReadonlyArray<number>) =>
  (outcome: RunnerOutcome): RunnerOutcome => {
    const order = Option.flatMap(statedOrder(outcome), (oldOrder) =>
      Option.flatMap(Arr.findFirstIndex(orders, (each) => each === oldOrder),
        (index) => PlayOrder.makeOption(index + 1)))
    return Match.valueTags(outcome, {
      [destination.Reached]: (each) => each,
      [destination.Home]: (each) => ({ ...each, order }),
      [destination.Out]: (each) => ({
        ...each, order, forceRemovedAtOut: Option.none(),
      }),
    })
  }
