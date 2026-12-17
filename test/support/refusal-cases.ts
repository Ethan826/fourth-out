// One refusal case of the step: a seeded state, events of which all but
// the last are applied, and the refusal the last must give. The check
// also builds the state again and compares it whole with the one the
// step was given, so a refused event is seen to change nothing.
import { expect } from "@effect/vitest"
import { Result } from "effect"
import type { EventRef } from "../../src/domain/effective.ts"
import {
  GameEventKind,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import type { GameState } from "../../src/domain/state.ts"
import { step, type Inconsistency } from "../../src/features/step.ts"
import { after, at, seeded, type Seed } from "./step.ts"

/** A refusal case. */
export interface Case {
  readonly name: string
  readonly seed: Seed
  readonly events: ReadonlyArray<EncodedGameEvent>
  readonly refusal: (event: EventRef) => Inconsistency
}

/** The reserved event, batting out of turn. */
export const battingOrderAdjustment: EncodedGameEvent = {
  _tag: GameEventKind.enums.BattingOrderAdjustment,
}

/**
 * Asserts that the last event, at "n@A#0" after the others at "2@A#0" on,
 * is refused with the case's refusal, and that the state it was given
 * equals the same state built again (ruling 10).
 */
export const expectRefusal = ({
  seed,
  events,
  refusal,
}: Omit<Case, "name">) => {
  const effective = events.map((each, index) =>
    at(`${String(index + 2)}@A#0`, each),
  )
  const last = effective[effective.length - 1]
  if (last === undefined) return expect.unreachable("no event")
  const build = (): GameState => after(seeded(seed), ...effective.slice(0, -1))
  const state = build()
  expect(step(state, last)).toEqual(Result.fail(refusal(last.ref)))
  expect(state).toEqual(build())
}
