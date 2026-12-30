/**
 * The order of a play's outs and crossings of the plate (design section
 * 7.6; coordinator ruling R1, items 2 and 3; task ruling 9): each out
 * and crossing with the `order` its stated outcome gives, and the three
 * checks of a stated order, on every batter play and runner play.
 */
import { Array as Arr, Match, Option, Order, Struct } from "effect"
import {
  DestinationKind,
  type PlateBase,
  type RunnerOrigin,
} from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import type {
  ResolvedOutcome,
  ResolvedOutcomes,
} from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import type { PlayOut } from "./forces.ts"
import {
  PlayOrderInvalid,
  PlayOrderMissing,
  RunnerPassed,
} from "./inconsistencies.ts"
import { byOrigin, originOrder, statesForceRemoved } from "./places.ts"
import { outsAfter, outsPerHalf } from "./resolve.ts"

/** One out or plate crossing in a play. */
export interface Moment {
  /**
   * The batter or starting base of the runner whose out or crossing this is.
   */
  readonly origin: RunnerOrigin
  /**
   * The one-based order stated among the play's outs and crossings, or none if
   * unstated.
   */
  readonly order: Option.Option<number>
  /** The details of the out, or none when this moment is a crossing. */
  readonly out: Option.Option<PlayOut>
}

/**
 * The outs and crossings of a resolved play, in the order of origins,
 * the batter first. An outcome the play did not state has no order and
 * no removed force.
 */
export const momentsOf = (
  outcomes: ResolvedOutcomes,
): ReadonlyArray<Moment> => {
  const momentOf = (origin: RunnerOrigin) =>
    Option.flatMap(outcomes[origin], (each) => momentFrom(origin, each))
  return Arr.getSomes(Arr.map(originOrder, momentOf))
}

/** The outs among a play's moments, in the same order. */
export const outsAmong = (
  moments: ReadonlyArray<Moment>,
): ReadonlyArray<Moment> => Arr.filter(moments, isOutMoment)

/** Whether every one of some moments states an order. */
export const allOrdered = (moments: ReadonlyArray<Moment>): boolean =>
  Arr.every(moments, hasOrder)

/**
 * `PlayOrderMissing` with the outs and crossings that have no order,
 * when the play needs one: when it makes the third out while a runner
 * crosses (design section 7.6), or when it states an order for any of
 * them, since an order is all or nothing (coordinator ruling R1, item
 * 3). A default is given an order only by stating it.
 */
export const playOrderMissing = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<PlayOrderMissing> => {
  const moments = momentsOf(outcomes)
  const isCrossing = (each: Moment) => Option.isNone(each.out)
  const endsHalf = outsAfter(state, outcomes) >= outsPerHalf
  const needed =
    Arr.some(moments, hasOrder) || (endsHalf && Arr.some(moments, isCrossing))
  const missing = Arr.map(Arr.filter(moments, lacksOrder), originOf)
  return needed && Arr.isReadonlyArrayNonEmpty(missing)
    ? Option.some(new PlayOrderMissing({ event: ref, origins: missing }))
    : Option.none()
}

/**
 * `PlayOrderInvalid` with every origin whose order is repeated or above
 * the number of the play's outs and crossings (coordinator ruling R1,
 * item 2). Given an order on each of n outcomes, that is exactly when
 * the orders are not 1 to n.
 */
export const playOrderInvalid = (
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<PlayOrderInvalid> => {
  const moments = momentsOf(outcomes)
  const orders = Arr.getSomes(Arr.map(moments, orderOfMoment))
  const isRepeated = (order: number) =>
    Arr.length(Arr.filter(orders, (each) => each === order)) > 1
  const isInvalid = (each: Moment) =>
    Option.exists(
      each.order,
      (order) => order > Arr.length(moments) || isRepeated(order),
    )
  const invalid = Arr.map(Arr.filter(moments, isInvalid), originOf)
  return Arr.isReadonlyArrayNonEmpty(invalid)
    ? Option.some(new PlayOrderInvalid({ event: ref, origins: invalid }))
    : Option.none()
}

/**
 * `RunnerPassed` when a play's stated order has a runner cross the plate
 * before a runner who began ahead of him and also crossed: the trailing
 * runner passed him, who was not out (OBR rule 5.09(b)(9); coordinator
 * ruling R8, F1). It holds on every play with orders, third out or not,
 * and reads an order already checked. Only two crossings are compared: a
 * runner ahead who is put out may have crossed and been called out on
 * appeal after the trailing runner scored (design section 7.6). With no
 * order stated nothing is known. The trailing runner is the first in the
 * order of origins, and the runner he passed the first ahead of him.
 */
export const crossedBeforeRunnerAhead = (
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<RunnerPassed> => {
  const crossings = Arr.filter(momentsOf(outcomes), isCrossingMoment)
  const passes = (behind: Moment) => (ahead: Moment) =>
    Order.isGreaterThan(byOrigin)(ahead.origin, behind.origin) &&
    crossesBefore(behind, ahead)
  const refusalOf =
    ({ origin }: Moment) =>
    (ahead: Moment) =>
      new RunnerPassed({ event: ref, origin, passed: ahead.origin })
  const refusalFor = (behind: Moment) =>
    Option.map(Arr.findFirst(crossings, passes(behind)), refusalOf(behind))
  return Arr.head(Arr.getSomes(Arr.map(crossings, refusalFor)))
}

/** An outcome's moment: an out or a crossing, with its stated facts. */
const momentFrom = (
  origin: RunnerOrigin,
  outcome: ResolvedOutcome,
): Option.Option<Moment> => {
  const order = Option.flatMap(outcome.stated, statedOrder)
  const forceRemoved = Option.exists(outcome.stated, statesForceRemoved)
  const outAtPlace = (place: PlateBase): Moment => ({
    origin,
    order,
    out: Option.some({ origin, place, forceRemoved }),
  })
  return Match.value(outcome.destination).pipe(
    Match.tag(DestinationKind.enums.Home, () =>
      Option.some({ origin, order, out: Option.none() }),
    ),
    Match.tag(DestinationKind.enums.Out, (each) =>
      Option.some(outAtPlace(placeOf(each))),
    ),
    Match.orElse(() => Option.none()),
  )
}

/**
 * The stated run or out order (event model §7.6), if supplied. Reaching
 * a base has no order.
 */
export const statedOrder = (outcome: RunnerOutcome): Option.Option<number> =>
  Match.value(outcome).pipe(
    Match.tag(DestinationKind.enums.Home, ({ order }) => order),
    Match.tag(DestinationKind.enums.Out, ({ order }) => order),
    Match.orElse(() => Option.none()),
  )

/**
 * The place an out was made. The field is read with `Struct.get`, since
 * the lint reserves the name `at` for the native array method.
 */
const placeOf = (out: { readonly at: PlateBase }): PlateBase =>
  Struct.get(out, "at")

/** A moment's origin. */
const originOf = (each: Moment): RunnerOrigin => each.origin

/** A moment's order, if stated. */
const orderOfMoment = (each: Moment): Option.Option<number> => each.order

/** Whether a moment states an order. */
const hasOrder = (each: Moment): boolean => Option.isSome(each.order)

/** Whether a moment states no order. */
const lacksOrder = (each: Moment): boolean => Option.isNone(each.order)

/** Whether a moment is an out. */
const isOutMoment = (each: Moment): boolean => Option.isSome(each.out)

/** Whether a moment is a crossing of the plate. */
const isCrossingMoment = (each: Moment): boolean => Option.isNone(each.out)

/** Whether both moments state an order and the first's comes earlier. */
const crossesBefore = (first: Moment, second: Moment): boolean =>
  Option.exists(first.order, (earlier) =>
    Option.exists(second.order, (later) => earlier < later),
  )
