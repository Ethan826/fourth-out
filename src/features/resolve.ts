/**
 * The resolved outcomes of a play (design sections 7.7 and 8.2): each
 * runner's claim, or else his award, or else his default; and the checks
 * that read where every runner ends (design section 8.6).
 */
import { Array as Arr, Match, Option } from "effect"
import {
  Bases,
  DestinationKinds,
  RunnerOrigins,
  type Base,
  type RunnerOrigin,
} from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { PlayerId } from "../domain/players.ts"
import type {
  Destination,
  ResolvedDestination,
  ResolvedOutcome,
  ResolvedOutcomes,
} from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import type { Award } from "./awards.ts"
import {
  LaterTranches,
  NotYetSupported,
  RunnerPassed,
  RunnersOnOneBase,
  TooManyOuts,
} from "./inconsistencies.ts"
import {
  baseOf,
  baseOrder,
  destinationRank,
  isCrossing,
  isOut,
  originOrder,
  originRank,
  reachedAt,
} from "./places.ts"
import type { Claims } from "./runner-claims.ts"
import { notYet } from "./support.ts"

/** A runner's origin with where he ends the play. */
type Ended = readonly [RunnerOrigin, Destination]

/** The outs that end a half-inning (OBR rule 5.08). */
export const outsPerHalf = 3

/**
 * Each runner's resolved outcome (design section 7.7): his claim, or his
 * award, or else the default, which for a runner on base is to stay and
 * for the batter is the result's own.
 */
export const resolveOutcomes = (
  state: GameState,
  claims: Claims,
  batter: Option.Option<readonly [PlayerId, Destination]>,
  award: Option.Option<Award>,
): ResolvedOutcomes => {
  const awarded = (origin: RunnerOrigin) =>
    Option.flatMap(award, (each) => each.destinations[origin])
  const resolve =
    (origin: RunnerOrigin, fallback: Destination) =>
    (runner: PlayerId): ResolvedOutcome => {
      const claim = claims[origin]
      const claimed = Option.map(claim, (each) => each.destination)
      const destination = Option.getOrElse(
        Option.orElse(claimed, () => awarded(origin)),
        () => fallback,
      )
      return {
        runner,
        destination: resolvedOf(destination),
        stated: Option.flatMap(claim, (each) => each.stated),
      }
    }
  const onBase = (base: Base) =>
    Option.map(state.bases[base], (each) =>
      resolve(base, reachedAt(base))(each.player),
    )
  return {
    [RunnerOrigins.Batter]: Option.map(batter, ([player, fallback]) =>
      resolve(RunnerOrigins.Batter, fallback)(player),
    ),
    [Bases.First]: onBase(Bases.First),
    [Bases.Second]: onBase(Bases.Second),
    [Bases.Third]: onBase(Bases.Third),
  }
}

/**
 * The first base two runners end on, with their origins in order
 * (design section 8.6, `RunnersOnOneBase`).
 */
export const runnersOnOneBase = (
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<RunnersOnOneBase> => {
  const endsOn =
    (base: Base) =>
    ([, destination]: Ended) =>
      Option.exists(baseOf(destination), (each) => each === base)
  const originOf = ([origin]: Ended) => origin
  const sharedBy = (base: Base): Option.Option<RunnersOnOneBase> => {
    const origins = Arr.map(
      Arr.filter(destinationsOf(outcomes), endsOn(base)),
      originOf,
    )
    return Arr.isReadonlyArrayNonEmpty(origins) && Arr.length(origins) > 1
      ? Option.some(new RunnersOnOneBase({ event: ref, base, origins }))
      : Option.none()
  }
  return Arr.head(Arr.getSomes(Arr.map(baseOrder, sharedBy)))
}

/**
 * The first runner who ends safe ahead of a safe runner who began ahead
 * of him (design section 8.6, `RunnerPassed`), the trailing runner first.
 * Two runners who both score pass nobody.
 */
export const runnerPassed = (
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<RunnerPassed> => {
  const safe = Arr.filter(destinationsOf(outcomes), isSafe)
  const isPassedBy =
    ([behind, behindEnd]: Ended) =>
    ([ahead, aheadEnd]: Ended) =>
      originRank[ahead] > originRank[behind] &&
      destinationRank(behindEnd) > destinationRank(aheadEnd)
  const refusalFor =
    (origin: RunnerOrigin) =>
    ([passed]: Ended) =>
      new RunnerPassed({ event: ref, origin, passed })
  const passes = (behind: Ended) => {
    const [origin] = behind
    return Option.map(
      Arr.findFirst(safe, isPassedBy(behind)),
      refusalFor(origin),
    )
  }
  return Arr.head(Arr.getSomes(Arr.map(safe, passes)))
}

/** The origins of the runners a play puts out, in order. */
export const outsOf = (
  outcomes: ResolvedOutcomes,
): ReadonlyArray<RunnerOrigin> =>
  Arr.map(Arr.filter(destinationsOf(outcomes), isPutOut), ([origin]) => origin)

/** How many runners a play brings home. */
export const runsOf = (outcomes: ResolvedOutcomes): number =>
  Arr.length(Arr.filter(destinationsOf(outcomes), crossesThePlate))

/** The half's outs after a play. */
export const outsAfter = (
  state: GameState,
  outcomes: ResolvedOutcomes,
): number => state.outs + Arr.length(outsOf(outcomes))

/** `TooManyOuts`, with the total, when a play takes the half past three. */
export const tooManyOuts = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<TooManyOuts> =>
  outsAfter(state, outcomes) > outsPerHalf
    ? Option.some(
        new TooManyOuts({ event: ref, outs: outsAfter(state, outcomes) }),
      )
    : Option.none()

/**
 * `NotYetSupported` for T05 when a play makes the third out while a
 * runner crosses the plate, which needs the order of its outs and
 * crossings to say whether the run counts (coordinator ruling 3).
 */
export const crossingOnThirdOut = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<NotYetSupported> =>
  outsAfter(state, outcomes) >= outsPerHalf && runsOf(outcomes) > 0
    ? Option.some(notYet(ref, LaterTranches.T05))
    : Option.none()

/**
 * A resolved destination; every crossing counts, since a crossing on a
 * third-out play is refused until T05 (coordinator ruling R1, item 7).
 */
const resolvedOf = (destination: Destination): ResolvedDestination =>
  Match.value(destination).pipe(
    Match.tag(DestinationKinds.Home, () => ({
      _tag: DestinationKinds.Home,
      counted: true,
    })),
    Match.orElse((other): ResolvedDestination => other),
  )

/** The resolved destinations, by origin, of the runners a play has. */
const destinationsOf = (outcomes: ResolvedOutcomes): ReadonlyArray<Ended> => {
  const endedOf = (origin: RunnerOrigin) =>
    Option.map(outcomes[origin], (each): Ended => [origin, each.destination])
  return Arr.getSomes(Arr.map(originOrder, endedOf))
}

/** Whether a runner ends safe: on a base or across the plate. */
const isSafe = ([, destination]: Ended): boolean => !isOut(destination)

/** Whether a runner is put out. */
const isPutOut = ([, destination]: Ended): boolean => isOut(destination)

/** Whether a runner crosses the plate. */
const crossesThePlate = ([, destination]: Ended): boolean =>
  isCrossing(destination)
