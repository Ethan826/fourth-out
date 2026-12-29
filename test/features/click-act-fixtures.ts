import { assert, expect } from "@effect/vitest"
import { Option, Predicate } from "effect"
import type { ClickButton } from "../../src/domain/click-button.ts"
import type { ClickEntry, ShortCountFix } from "../../src/domain/click-play.ts"
import type { UmpireCount } from "../../src/domain/divergence.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import { actFor } from "../../src/features/click-act.ts"
import { usualEntry } from "../../src/features/click-usual.ts"
import { pitch } from "../support/encoded.ts"
import { applied, at, played, type Seed } from "../support/step.ts"
import { identity, kinds } from "./click-fixtures.ts"

export const p = PitchOutcome.enums

export const pitches = (seed: Seed, ...outcomes: ReadonlyArray<PitchOutcome>) =>
  played(seed, ...outcomes.map((outcome) => pitch(outcome)))

export const usual = (state: GameState, button: ClickButton) => {
  const entry = usualEntry(state, button)
  assert(Option.isSome(entry))
  return entry.value
}

export const act = (
  state: GameState, button: ClickButton, entry: ClickEntry,
  shortCount = Option.none<ShortCountFix>(), fielders: ReadonlyArray<FieldingPosition> = [],
  umpireCount = Option.none<UmpireCount>(),
) => actFor(state, { button, fielders }, entry, {
  mainError: Option.none(), byOrigin: Option.none(), shortCount, umpireCount,
}, identity)

export const expectAct = (
  state: GameState, decision: ReturnType<typeof act>, ...events: ReadonlyArray<EncodedGameEvent>
) => {
  const expected = events.map((event, index) => ({
    ...at("18@A#2 (21@A)", event),
    versions: identity.versions,
    ref: { ...identity.ref, item: identity.ref.item + index },
  }))
  expect(decision).toEqual({ _tag: kinds.Ready, events: expected, uncounted: [] })
  assert(Predicate.isTagged(decision, kinds.Ready))
  return decision.events.reduce((before, event) => applied(before, event).after, state)
}
