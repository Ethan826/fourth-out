/**
 * Forces and the kind of each out (design section 7.6; task ruling 5):
 * which runners were forced at the start of a play, and, for the play's
 * outs in one order, whether each was a force, the batter-runner before
 * first, or a time play (OBR rule 5.08(a); OBR, Definitions of Terms,
 * "Force Play", and rule 5.09(b)(6)).
 */
import { Array as Arr, Match, Option, Order } from "effect"
import {
  Base,
  RunnerOrigin,
  type PlateBase,
} from "../domain/bases.ts"
import { ThirdOutKind } from "../domain/plays.ts"
import type {
  ResolvedOutcome,
  ResolvedOutcomes,
} from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import {
  baseOrder,
  becameRunner,
  byDistance,
  byOrigin,
  oneBaseAhead,
  outAt,
  statesForceRemoved,
} from "./places.ts"

/** The facts that establish forces at the start of a play. */
export interface Forces {
  /**
   * Whether the batter became a runner and can create forces on other runners.
   */
  readonly batterRuns: boolean
  /**
   * Whether the runner at each base was forced at the start of the play. False
   * for a vacant base.
   */
  readonly forced: Readonly<Record<Base, boolean>>
}

/** One out recorded on a play. */
export interface PlayOut {
  /** The batter or starting base of the runner put out. */
  readonly origin: RunnerOrigin
  /** The base or plate where the out was made. */
  readonly place: PlateBase
  /**
   * Whether the play states that the runner's force had been removed at the
   * out (`forceRemovedAtOut`).
   */
  readonly forceRemoved: boolean
}

type PartialOrder<A> = readonly [
  chosen: ReadonlyArray<A>, remaining: ReadonlyArray<A>,
]

/**
 * The forces at the start of a play (design section 7.6; task ruling 5;
 * owner ruling R3, point A). The batter becomes a runner on every batter
 * result but a foul-fly error, which leaves him no outcome, and a
 * strikeout whose batter is out at first without `forceRemovedAtOut`,
 * stated or by default; a runner play has no batter. Only then is a
 * runner forced, when every base behind him is occupied.
 */
export const forcesOf = (
  state: GameState,
  outcomes: ResolvedOutcomes,
  struckOut: boolean,
): Forces => {
  const runs = (each: ResolvedOutcome) =>
    !struckOut ||
    becameRunner(
      each.destination,
      Option.exists(each.stated, statesForceRemoved),
    )
  const batterRuns = Option.exists(outcomes[RunnerOrigin.enums.Batter], runs)
  const isOccupied = (base: Base) => Option.isSome(state.bases[base])
  const isBehind = (base: Base) => (each: Base) => each !== base
  const isForced = (base: Base) =>
    batterRuns &&
    isOccupied(base) &&
    Arr.every(Arr.takeWhile(baseOrder, isBehind(base)), isOccupied)
  return {
    batterRuns,
    forced: {
      [Base.enums.First]: isForced(Base.enums.First),
      [Base.enums.Second]: isForced(Base.enums.Second),
      [Base.enums.Third]: isForced(Base.enums.Third),
    },
  }
}

/**
 * The kind of each out of a play, its outs given in the play's order
 * (design section 7.6; owner ruling R3, point A). The batter's out is
 * `batterBeforeFirst` when he did not become a runner or is out at first
 * with the force not removed, and `timePlay` otherwise, on a strikeout
 * as on any other result. A runner's out is a `force` when he
 * was forced at the start, is put out at or before the base he was
 * forced to, his own touch had not removed the force, and no runner
 * behind him, the batter included, was put out earlier; else `timePlay`.
 */
export const kindsInOrder = (
  forces: Forces,
  outs: ReadonlyArray<PlayOut>,
): ReadonlyArray<ThirdOutKind> => {
  const kindAt = (out: PlayOut, index: number) =>
    kindOfOut(forces, Arr.map(Arr.take(outs, index), originOf), out)
  return Arr.map(outs, kindAt)
}

/**
 * Every permutation in input-position order, including one empty order
 * for empty input. Extend each prefix by one position at a time to keep
 * the choice order of Knuth's recursive construction (The Art of Computer
 * Programming, volume 4A, section 7.2.1.2) without using the call stack.
 */
export const ordersOf = <A>(
  items: ReadonlyArray<A>,
): ReadonlyArray<ReadonlyArray<A>> => {
  const initial: ReadonlyArray<PartialOrder<A>> = [[Arr.empty(), items]]
  const extendAll = (orders: ReadonlyArray<PartialOrder<A>>) =>
    Arr.flatMap(orders, extendOrder)
  const completed = Arr.reduce(items, initial, extendAll)
  const chosenItems = ([chosen]: PartialOrder<A>) => chosen
  return Arr.map(completed, chosenItems)
}

/** Choose by position so equal values still contribute separate orders. */
const extendOrder = <A>([chosen, remaining]: PartialOrder<A>) => {
  const choose = (item: A, position: number): PartialOrder<A> =>
    [Arr.append(chosen, item), Arr.remove(remaining, position)]
  return Arr.map(remaining, choose)
}

/** The origin of an out. */
const originOf = (out: PlayOut): RunnerOrigin => out.origin

/** The kind of one out, given the origins of the outs before it. */
const kindOfOut = (
  forces: Forces,
  earlier: ReadonlyArray<RunnerOrigin>,
  out: PlayOut,
): ThirdOutKind =>
  Match.value(out.origin).pipe(
    Match.when(RunnerOrigin.enums.Batter, () => batterOutKind(forces, out)),
    Match.orElse((base) => runnerOutKind(forces, earlier, base, out)),
  )

/**
 * The batter's out: before first when he did not become a runner or is
 * out at first untouched; a time play at first after his touch, or
 * anywhere beyond first (OBR rule 5.08(a)).
 */
const batterOutKind = (forces: Forces, out: PlayOut): ThirdOutKind =>
  !forces.batterRuns || (out.place === Base.enums.First && !out.forceRemoved)
    ? ThirdOutKind.enums.BatterBeforeFirst
    : ThirdOutKind.enums.TimePlay

/** A runner's out: a force while the force on him holds (section 7.6). */
const runnerOutKind = (
  forces: Forces,
  earlier: ReadonlyArray<RunnerOrigin>,
  base: Base,
  out: PlayOut,
): ThirdOutKind => {
  const isBehind = (each: RunnerOrigin) =>
    Order.isLessThan(byOrigin)(each, base)
  const withinForcedBase = Order.isLessThanOrEqualTo(byDistance)(
    outAt(out.place),
    oneBaseAhead[base],
  )
  return forces.forced[base] &&
    withinForcedBase &&
    !out.forceRemoved &&
    !Arr.some(earlier, isBehind)
    ? ThirdOutKind.enums.Force
    : ThirdOutKind.enums.TimePlay
}
