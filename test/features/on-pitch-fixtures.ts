import { assert } from "@effect/vitest"
import { Option, Predicate } from "effect"
import type { ClickEntry } from "../../src/domain/click-play.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import type { LikelyPlace, LikelyResults } from "../../src/domain/likely-results.ts"
import type { RunnerButton } from "../../src/domain/on-pitch.ts"
import type { BatterResult } from "../../src/domain/plays.ts"
import type { GameState } from "../../src/domain/state.ts"
import { onPitchChoices, startingEntry } from "../../src/features/on-pitch-choices.ts"
import { playOnPitch } from "../../src/features/on-pitch-play.ts"
import type { EncodedBatterPlay } from "../support/encoded.ts"
import { applied, typed } from "../support/step.ts"
import {
  answersFor, expectedBatter, identity, results, running,
} from "./click-fixtures.ts"

export const recorded = (
  state: GameState, result: BatterResult = results.Strikeout,
  more: Partial<EncodedBatterPlay> = {},
) => {
  const event = typed(expectedBatter(state, result, more))
  assert(Predicate.isTagged(event, GameEventKind.enums.BatterPlay))
  return event
}

export const recordedAfter = (state: GameState, event: ReturnType<typeof recorded>) =>
  applied(state, { ...identity, event }).after

export const join = (
  state: GameState, event: ReturnType<typeof recorded>, button: RunnerButton | undefined,
  entry: ClickEntry, answers: Parameters<typeof answersFor>[0] = {},
) => playOnPitch(state, event, Option.fromUndefinedOr(button), entry,
  answersFor(answers), identity)

export const offered = (
  table: LikelyResults, state: GameState, event: ReturnType<typeof recorded>, button: RunnerButton,
) => onPitchChoices(table, state, event, button, identity)

export const startEntry = (
  table: LikelyResults, state: GameState, event: ReturnType<typeof recorded>, button?: RunnerButton,
) => startingEntry(table, state, event, Option.fromUndefinedOr(button), identity)

export const withBatter = (batter: LikelyPlace, entry: ClickEntry): ClickEntry =>
  ({ ...entry, batter: Option.some(batter) })

export const alongside = (
  batter: LikelyPlace, ...args: Parameters<typeof running>
) => withBatter(batter, running(...args))
