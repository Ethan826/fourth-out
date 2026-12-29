import { assert } from "@effect/vitest"
import { Option, Predicate, Schema } from "effect"
import { RuleDivergence, UmpireCount } from "../../src/domain/divergence.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import type { PitchOutcome } from "../../src/domain/pitch.ts"
import type { GameState } from "../../src/domain/state.ts"
import { pitchActFor } from "../../src/features/pitch-act.ts"
import { pitch } from "../support/encoded.ts"
import { identity } from "./click-fixtures.ts"
import { p, pitches } from "./click-act-fixtures.ts"
import { typed, type Seed } from "../support/step.ts"

export const pitchKinds = PitchActKind.enums
export const threeBalls = [p.Ball, p.Ball, p.Ball] as const
export const twoStrikes = [p.CalledStrike, p.CalledStrike] as const
export const ballFour = (seed: Seed = {}) => pitches(seed, ...threeBalls, p.Ball)
export const strikeThree = (seed: Seed = {}) =>
  pitches(seed, ...twoStrikes, p.CalledStrike)

export const umpire = (balls: number, strikes: number) => {
  const count = Schema.decodeUnknownOption(UmpireCount)({ balls, strikes })
  assert(Option.isSome(count))
  return count.value
}

export const continued = (outcome: PitchOutcome, umpireCount: UmpireCount) => ({
  ...pitch(outcome), divergence: {
    kind: RuleDivergence.enums.MissedCountContinued, umpireCount,
  },
})

export const effectivePitch = (encoded: ReturnType<typeof pitch>) => {
  const event = typed(encoded)
  assert(Predicate.isTagged(event, GameEventKind.enums.Pitch))
  return { ...identity, event }
}

export const typedAct = (state: GameState, outcome: PitchOutcome, count = Option.none<UmpireCount>()) =>
  pitchActFor(state, pitch(outcome), count, identity)

export const ready = (decision: ReturnType<typeof typedAct>) => {
  assert(Predicate.isTagged(decision, pitchKinds.Ready))
  return decision.events
}
