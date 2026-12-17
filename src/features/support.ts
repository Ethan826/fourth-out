/**
 * The end of the step's support (coordinator ruling 3): what T06 scores,
 * refused as `NotYetSupported`, so the step never gives a wrong or
 * partial state.
 */
import { Predicate } from "effect"
import type { EventRef } from "../domain/effective.ts"
import { Half } from "../domain/game.ts"
import { RunnerPlayKind } from "../domain/plays.ts"
import type { RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import { NotYetSupported, type LaterTranche } from "./inconsistencies.ts"

/** The inning whose top half is the last the step scores. */
const lastInningScored = 9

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
  (state.inning === lastInningScored && state.half === Half.enums.Bottom)

/** Whether a runner-play part is a balk (design section 7.4). */
export const isBalk = (part: RunnerPlayPart): boolean =>
  Predicate.isTagged(part, RunnerPlayKind.enums.Balk)
