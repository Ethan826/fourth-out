import { expect } from "@effect/vitest"
import type { EffectiveEvent } from "../../src/domain/effective.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import { Half, Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import type { Inconsistency } from "../../src/features/step.ts"
import { scoreEvent, scoreFrom } from "../features/step-oracle-game.ts"
import { actualState, expectedState } from "../features/step-oracle-snapshot.ts"
import { opening } from "../features/step-oracle-state.ts"
import { refuses } from "./refusals.ts"
import { after, seeded, setupOf, type Seed } from "./step.ts"

/** Check every state in a section 7.8 example against the plain scorer. */
export const workedLineup = (
  setup: EncodedGameSetup,
  seed: Pick<Seed, "half" | "outs" | "due">,
) => {
  let state = seeded(seed, setup)
  let scorer = scoreFrom(setupOf(setup), {
    ...opening,
    top: seed.half !== Half.enums.Bottom,
    outs: seed.outs ?? 0,
    due: [
      (seed.due?.[Team.enums.VisitingTeam] ?? 1) - 1,
      (seed.due?.[Team.enums.HomeTeam] ?? 1) - 1,
    ],
  })
  expect(actualState(state)).toEqual(expectedState(scorer))
  return {
    apply: (event: EffectiveEvent<GameEvent>) => {
      const scored = scoreEvent(scorer, event.event, event.ref)
      if (scored === undefined) return expect.unreachable("oracle refused")
      state = after(state, event)
      scorer = scored
      expect(actualState(state)).toEqual(expectedState(scorer))
      return state
    },
    refuse: (event: EffectiveEvent<GameEvent>, refusal: Inconsistency) => {
      refuses(state, event, refusal)
      expect(scoreEvent(scorer, event.event, event.ref)).toBeUndefined()
      expect(actualState(state)).toEqual(expectedState(scorer))
    },
  }
}
