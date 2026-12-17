import { expect } from "@effect/vitest"
import { Result } from "effect"
import type { EffectiveEvent } from "../../src/domain/effective.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import type { GameState } from "../../src/domain/state.ts"
import { step, type Inconsistency } from "../../src/features/step.ts"

/** Compare the whole refusal and verify atomicity (sections 8.2, 8.6). */
export const refuses = (
  state: GameState, event: EffectiveEvent<GameEvent>, refusal: Inconsistency,
) => {
  const snapshot = JSON.stringify(state)
  expect(step(state, event)).toEqual(Result.fail(refusal))
  expect(JSON.stringify(state)).toBe(snapshot)
}
