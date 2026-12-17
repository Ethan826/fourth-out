/**
 * The third out a play makes and the runs it lets count (design sections
 * 7.6 and 8.2; OBR rule 5.08(a); task rulings 8 and 9). The checks that
 * read the same forces are in `out-checks.ts`.
 */
import { Array as Arr, Match, Option, Order, pipe } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
} from "../domain/bases.ts"
import { ThirdOutKind } from "../domain/plays.ts"
import type {
  ResolvedOutcome,
  ResolvedOutcomes,
  ThirdOut,
} from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import { kindsInOrder, ordersOf, type Forces, type PlayOut } from "./forces.ts"
import {
  allOrdered,
  momentsOf,
  outsAmong,
  type Moment,
} from "./play-order.ts"
import { outsAfter, outsPerHalf } from "./resolve.ts"

/** The third out as identified while scoring a play. */
export interface Made extends ThirdOut {
  /**
   * The third out's one-based position among the play's outs and plate
   * crossings, or none when the play gives no order.
   */
  readonly order: Option.Option<number>
}

/** A resolved play after scoring its crossings. */
export interface Scored {
  /**
   * The resolved outcomes by starting origin, with any plate crossings
   * marked counted or uncounted.
   */
  readonly outcomes: ResolvedOutcomes
  /**
   * The play's third-out origin and scoring kind, when known. None if the
   * play made no third out.
   */
  readonly thirdOut: Option.Option<ThirdOut>
}

/**
 * A play scored, given its third out from {@link thirdOutMade} (design
 * section 7.6): with no third out every crossing counts; on a third out
 * of kind `timePlay` a crossing counts when its order is smaller than
 * the third out's; on any other third out none does. A crossing that
 * does not count stays in the play (task ruling 8).
 */
export const scored = (
  made: Option.Option<Made>,
  outcomes: ResolvedOutcomes,
): Scored => {
  const moments = momentsOf(outcomes)
  const countsFor = (origin: RunnerOrigin) =>
    Option.match(made, {
      onNone: () => true,
      onSome: (third) => countsBefore(third, orderOf(moments, origin)),
    })
  const withCount = (origin: RunnerOrigin) =>
    Option.map(outcomes[origin], (each) => counted(each, countsFor(origin)))
  return {
    outcomes: {
      [RunnerOrigin.enums.Batter]: withCount(RunnerOrigin.enums.Batter),
      [Base.enums.First]: withCount(Base.enums.First),
      [Base.enums.Second]: withCount(Base.enums.Second),
      [Base.enums.Third]: withCount(Base.enums.Third),
    },
    thirdOut: Option.map(made, ({ origin, kind }) => ({ origin, kind })),
  }
}

/**
 * The third out, if the play makes it (design section 7.6). It is the
 * play's last out. With a stated order its runner and kind follow that
 * order; with none, its kind is the one every order of the outs gives,
 * or none, and its runner is the play's only out, or none.
 */
export const thirdOutMade = (
  state: GameState,
  forces: Forces,
  outcomes: ResolvedOutcomes,
): Option.Option<Made> => {
  const outMoments = outsAmong(momentsOf(outcomes))
  const unordered = (): Made => ({
    origin: Option.map(onlyOne(outMoments), originOfMoment),
    kind: commonKind(forces, outsOf(outMoments)),
    order: Option.none(),
  })
  const made = Option.match(inStatedOrder(outMoments), {
    onNone: unordered,
    onSome: (ordered) => lastOf(forces, ordered),
  })
  return outsAfter(state, outcomes) >= outsPerHalf
    ? Option.some(made)
    : Option.none()
}

/**
 * Some out moments sorted by their stated order, when every one states
 * an order (an order is all or nothing, coordinator ruling R1, item 3).
 */
export const inStatedOrder = (
  outMoments: ReadonlyArray<Moment>,
): Option.Option<ReadonlyArray<Moment>> =>
  Arr.isReadonlyArrayNonEmpty(outMoments) && allOrdered(outMoments)
    ? Option.some(Arr.sort(outMoments, byOrder))
    : Option.none()

/** The outs of some moments, in the same order. */
export const outsOf = (
  moments: ReadonlyArray<Moment>,
): ReadonlyArray<PlayOut> => Arr.getSomes(Arr.map(moments, outOfMoment))

/** Moments by their stated order. */
const byOrder = Order.mapInput(Order.Number, (each: Moment) =>
  Option.getOrElse(each.order, () => 0),
)

/** The third out of outs in their stated order: the last of them. */
const lastOf = (forces: Forces, ordered: ReadonlyArray<Moment>): Made => {
  const last = Arr.last(ordered)
  return {
    origin: Option.map(last, originOfMoment),
    kind: Arr.last(kindsInOrder(forces, outsOf(ordered))),
    order: Option.flatMap(last, (each) => each.order),
  }
}

/** The last out's kind when every order of the outs gives the same one. */
const commonKind = (
  forces: Forces,
  outs: ReadonlyArray<PlayOut>,
): Option.Option<ThirdOutKind> => {
  const lastKind = (order: ReadonlyArray<PlayOut>) =>
    Arr.last(kindsInOrder(forces, order))
  const kinds = Arr.dedupe(Arr.getSomes(Arr.map(ordersOf(outs), lastKind)))
  return onlyOne(kinds)
}

/** Whether a crossing with this order counts before the third out. */
const countsBefore = (third: Made, order: Option.Option<number>): boolean =>
  Option.contains(third.kind, ThirdOutKind.enums.TimePlay) &&
  Option.exists(Option.all([order, third.order]), ([crossing, out]) =>
    crossing < out,
  )

/** A resolved outcome with its crossing, if any, counted or not. */
const counted = (
  outcome: ResolvedOutcome,
  counts: boolean,
): ResolvedOutcome =>
  Match.value(outcome.destination).pipe(
    Match.tag(DestinationKind.enums.Home, () => ({
      ...outcome,
      destination: { _tag: DestinationKind.enums.Home, counted: counts },
    })),
    Match.orElse(() => outcome),
  )

/** The order of an origin's moment, if it has one with an order. */
const orderOf = (
  moments: ReadonlyArray<Moment>,
  origin: RunnerOrigin,
): Option.Option<number> =>
  pipe(
    Arr.findFirst(moments, (each) => each.origin === origin),
    Option.flatMap((each) => each.order),
  )

/** A moment's out, none for a crossing. */
const outOfMoment = (each: Moment): Option.Option<PlayOut> => each.out

/** A moment's origin. */
const originOfMoment = (each: Moment): RunnerOrigin => each.origin

/** The one item of a list that has exactly one. */
const onlyOne = <A>(items: ReadonlyArray<A>): Option.Option<A> =>
  Arr.length(items) === 1 ? Arr.head(items) : Option.none()
