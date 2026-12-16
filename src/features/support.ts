/**
 * The end of T04's support (coordinator ruling 3): what a later tranche
 * scores, refused as `NotYetSupported` with that tranche, so T04 never
 * gives a wrong or partial state.
 */
import { Array as Arr, HashSet, Match, Option, Predicate } from "effect"
import { DestinationKinds } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { BatterPlay, RunnerPlay } from "../domain/events.ts"
import { Halves } from "../domain/game.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import { BatterResults, RunnerPlayKinds } from "../domain/plays.ts"
import type { RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import {
  LaterTranches,
  NotYetSupported,
  type LaterTranche,
} from "./inconsistencies.ts"
import { originOrder } from "./places.ts"
import {
  batterPlayStated,
  runnerPlayStated,
  type StatedOutcomes,
} from "./runner-claims.ts"

/** The inning whose top half is the last T04 scores. */
const lastInningScored = 9

/**
 * The batter results T04 scores (coordinator ruling 2): the walks, the
 * hit by pitch and the strikeout. The rest are T05's.
 */
const resultsScored: ReadonlyArray<string> = [
  BatterResults.Walk,
  BatterResults.IntentionalWalk,
  BatterResults.IntentionalWalkSignaled,
  BatterResults.HitByPitch,
  BatterResults.Strikeout,
]

/** The refusal of an event for a later tranche. */
export const notYet = (ref: EventRef, tranche: LaterTranche) =>
  new NotYetSupported({ event: ref, tranche })

/**
 * Whether the top of the ninth is complete, after which endings and the
 * placed runner apply, which are T06's (coordinator ruling 3). The event
 * that completes the top of the ninth is accepted; the next is not.
 */
export const beyondSupport = (state: GameState): boolean =>
  state.inning > lastInningScored ||
  (state.inning === lastInningScored && state.half === Halves.Bottom)

/** Whether a runner-play part is a balk (design section 7.4). */
export const isBalk = (part: RunnerPlayPart): boolean =>
  Predicate.isTagged(part, RunnerPlayKinds.Balk)

/**
 * The T05 refusal of a batter play (coordinator ruling R1, items 2c and
 * 5): a result T04 does not score, a mark, an order, a removed force, or
 * a balk alongside.
 */
export const batterPlayForLater = (
  ref: EventRef,
  play: typeof BatterPlay.Type,
): Option.Option<NotYetSupported> =>
  !Arr.contains(resultsScored, play.result) ||
  HashSet.size(play.marks) > 0 ||
  anyOrderOrForce(batterPlayStated(play.runners)) ||
  Arr.some(play.alongside, isBalk)
    ? Option.some(notYet(ref, LaterTranches.T05))
    : Option.none()

/** The T05 refusal of a runner play that states an order or a force. */
export const runnerPlayForLater = (
  ref: EventRef,
  play: typeof RunnerPlay.Type,
): Option.Option<NotYetSupported> =>
  anyOrderOrForce(runnerPlayStated(play.runners))
    ? Option.some(notYet(ref, LaterTranches.T05))
    : Option.none()

/** Whether an outcome states an order or a removed force (7.6). */
const statesOrderOrForce = (outcome: RunnerOutcome): boolean =>
  Match.value(outcome).pipe(
    Match.tag(DestinationKinds.Home, ({ order }) => Option.isSome(order)),
    Match.tag(
      DestinationKinds.Out,
      ({ order, forceRemovedAtOut }) =>
        Option.isSome(order) || Option.isSome(forceRemovedAtOut),
    ),
    Match.orElse(() => false),
  )

/**
 * Whether any stated outcome of a play states an order or a removed
 * force, read by the declared origins (coordinator ruling R3, item F3).
 */
const anyOrderOrForce = (stated: StatedOutcomes): boolean =>
  Arr.some(originOrder, (origin) =>
    Option.exists(stated[origin], statesOrderOrForce),
  )
