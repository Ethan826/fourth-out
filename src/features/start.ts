/**
 * The start of replay (design section 8.2): the state before any event,
 * from the effective setup, or the refusal of its lineup cards.
 */
import { Result } from "effect"
import type { EffectiveSetup } from "../domain/effective.ts"
import type { GameSetup } from "../domain/game.ts"
import type { GameState } from "../domain/state.ts"
import { IllegalLineup } from "./inconsistencies.ts"
import { checkLineupCards, type IllegalLineupCard } from "./lineup-card.ts"
import { initialState } from "./sides.ts"

/**
 * The state before any event (design section 8.2), or `IllegalLineup`
 * with the setup entry and the version in force, copied unchanged, when
 * a lineup card breaks a relation of design section 7.8.
 */
export const start = (
  setup: EffectiveSetup<GameSetup>,
): Result.Result<GameState, IllegalLineup> =>
  Result.mapBoth(checkLineupCards(setup.setup), {
    onFailure: (card: IllegalLineupCard) =>
      new IllegalLineup({
        setup: setup.entry,
        version: setup.version,
        team: card.team,
        reason: card.reason,
      }),
    onSuccess: initialState,
  })
