/**
 * The resolved outcomes of a play (design sections 7.7 and 8.2): each
 * runner's claim, or else his award, or else his default; and the checks
 * that read where every runner ends (design section 8.6).
 */
import { Array as Arr, Match, Option, Order, Predicate } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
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
  RunnerPassed,
  RunnersOnOneBase,
  TooManyOuts,
} from "./inconsistencies.ts"
import {
  baseOf,
  baseOrder,
  byDistance,
  byOrigin,
  isOut,
  originOrder,
  reachedAt,
} from "./places.ts"
import type { Claims } from "./runner-claims.ts"

/** A runner's origin with where he ends the play. */
type Ended = readonly [RunnerOrigin, ResolvedDestination]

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
    [RunnerOrigin.enums.Batter]: Option.map(batter, ([player, fallback]) =>
      resolve(RunnerOrigin.enums.Batter, fallback)(player),
    ),
    [Base.enums.First]: onBase(Base.enums.First),
    [Base.enums.Second]: onBase(Base.enums.Second),
    [Base.enums.Third]: onBase(Base.enums.Third),
  }
}

/**
 * Whether a runner stays on his base by default: nothing states or implies
 * an outcome for him and no award moves him (design section 7.7). No part
 * implies a stay, so an unstated outcome that ends on its own base is one.
 * The batter never stays.
 */
export const staysUnstated = (
  origin: RunnerOrigin,
  outcome: ResolvedOutcome,
): boolean =>
  Option.isNone(outcome.stated) &&
  Option.exists(baseOf(outcome.destination), (base) => base === origin)

/**
 * The first base two runners end on, with their origins in order
 * (design section 8.6, `RunnersOnOneBase`). On a play whose outs bring
 * the half to exactly three, a base shared by one runner who stays
 * unstated and one other runner is no refusal (design section 7.7, owner
 * ruling of 2026-12-19): the half is over, and the scorer left the stayer
 * unwritten. Two other runners on that base are still refused.
 */
export const runnersOnOneBase = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
): Option.Option<RunnersOnOneBase> => {
  const endsOn =
    (base: Base) =>
    ([, destination]: Ended) =>
      Option.exists(baseOf(destination), (each) => each === base)
  const originOf = ([origin]: Ended) => origin
  const endsHalf = outsAfter(state, outcomes) === outsPerHalf
  const sharedBy = (base: Base): Option.Option<RunnersOnOneBase> => {
    const origins = Arr.map(
      Arr.filter(destinationsOf(outcomes), endsOn(base)),
      originOf,
    )
    return Arr.isReadonlyArrayNonEmpty(origins) &&
      Arr.length(origins) > 1 &&
      !(endsHalf && leftBeside(outcomes, origins))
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
      Order.isGreaterThan(byOrigin)(ahead, behind) &&
      Order.isGreaterThan(byDistance)(behindEnd, aheadEnd)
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

/**
 * The runs a play scores: its crossings of the plate that count (design
 * section 7.6). A crossing that does not count scores nothing.
 */
export const runsOf = (outcomes: ResolvedOutcomes): number =>
  Arr.length(Arr.filter(destinationsOf(outcomes), scoresARun))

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
 * A resolved destination, each crossing counted until the play's third
 * out, if any, says otherwise (`scored` in `third-out.ts`).
 */
const resolvedOf = (destination: Destination): ResolvedDestination =>
  Match.value(destination).pipe(
    Match.tag(DestinationKind.enums.Home, () => ({
      _tag: DestinationKind.enums.Home,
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

/**
 * Whether the runners ending on one base are a runner who stays unstated
 * and exactly one other (design section 7.7): one runner arriving by a
 * stated outcome or a default arrival, never two.
 */
const leftBeside = (
  outcomes: ResolvedOutcomes,
  origins: ReadonlyArray<RunnerOrigin>,
): boolean => {
  const stays = (origin: RunnerOrigin) =>
    Option.exists(outcomes[origin], (each) => staysUnstated(origin, each))
  const arrivals = Arr.filter(origins, Predicate.not(stays))
  return Arr.some(origins, stays) && Arr.length(arrivals) === 1
}

/** Whether a runner ends safe: on a base or across the plate. */
const isSafe = ([, destination]: Ended): boolean => !isOut(destination)

/** Whether a runner is put out. */
const isPutOut = ([, destination]: Ended): boolean => isOut(destination)

/** Whether a runner crosses the plate and the run counts. */
const scoresARun = ([, destination]: Ended): boolean =>
  Match.value(destination).pipe(
    Match.tag(DestinationKind.enums.Home, ({ counted }) => counted),
    Match.orElse(() => false),
  )
