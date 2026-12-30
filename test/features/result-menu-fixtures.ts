import { assert, expect } from "@effect/vitest"
import { Option, Result } from "effect"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { divergencesOf } from "../../src/features/divergence.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { latestResult } from "../../src/features/recorded-result.ts"
import { replay } from "../../src/features/replay.ts"
import type { Decided } from "../../src/features/decide.ts"
import { raw } from "../support/batter-moves.ts"
import { success } from "../support/decisions.ts"
import { modelGame } from "../support/decision-model.ts"
import { correctEntry, pitch, retractEntry } from "../support/encoded.ts"
import { ball, play, strike } from "../support/plays.ts"
import { results } from "./click-fixtures.ts"

export const hit = pitch(PitchOutcome.enums.HitBatter)
export const noPitch = pitch(PitchOutcome.enums.NoPitch)
export const unknown = pitch(PitchOutcome.enums.Unknown)
export const intentionalBall = pitch(PitchOutcome.enums.IntentionalBall)
export const hbp = play(results.HitByPitch, "d1")
export const single = play(results.Single, "d1")

export const cases = [
  [results.Strikeout, [strike, strike, strike]],
  [results.Walk, [ball, ball, ball, ball]],
  [results.IntentionalWalk, [intentionalBall, intentionalBall, intentionalBall, intentionalBall]],
  [results.HitByPitch, [hit]],
] as const

export const inspected = (entries: Iterable<GameEntry>) => {
  const game = success(foldLedger(entries))
  return { game, played: replay(game) }
}

export const present = <A>(value: Option.Option<A>): A => {
  assert(Option.isSome(value))
  return value.value
}

export const latest = (entries: Iterable<GameEntry>) => {
  const { game, played } = inspected(entries)
  return present(latestResult(game, played))
}

export const correctedTo = (
  next: string, head: string, target: string,
  ...events: readonly [EncodedGameEvent, ...ReadonlyArray<EncodedGameEvent>]
) => raw(correctEntry(next, head, target, ...events))

export const retracted = (next: string, head: string, target: string) =>
  raw(retractEntry(next, head, target))

export const expectWrite = <E>(
  entries: ReadonlyArray<GameEntry>, actual: Result.Result<Decided, E>,
  expected: GameEntry,
) => {
  const [root, ...tail] = entries
  assert(root !== undefined)
  const model = success(modelGame([root, ...tail, expected]))
  const { events } = model.game
  const { rows } = model.played
  expect(actual).toEqual(Result.succeed({
    entry: expected, replay: { ...model.played, divergences: divergencesOf(events, rows) },
  }))
  const { entry } = success(actual)
  expect(success(foldLedger([...entries, entry])).events).toEqual(events)
}
