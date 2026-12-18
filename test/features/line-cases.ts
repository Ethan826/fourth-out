import { assert, expect } from "@effect/vitest"
import { Option, Result } from "effect"
import type { RunnerOrigin } from "../../src/domain/bases.ts"
import { Team } from "../../src/domain/game.ts"
import { decodeRawPlayLine, type RawPlayLine, PlayOrderNotDerivable } from "../../src/domain/raw-line.ts"
import type { GameState } from "../../src/domain/state.ts"
import { normalizePlay } from "../../src/features/line.ts"
import { step } from "../../src/features/step.ts"
import { without, type EncodedBatterPlay, type EncodedRunnerPlay } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"
import { eventRef, typed, view } from "../support/step.ts"
import { stateAfterLedger } from "../support/step-rows.ts"
import { prefixX, prefixY, prefixZ } from "../support/worked/section-13-9.ts"

export const x = stateAfterLedger(prefixX)
export const y = stateAfterLedger(prefixY)
export const z = stateAfterLedger(prefixZ)

type EncodedPlay = EncodedBatterPlay | EncodedRunnerPlay

export const lineOf = (
  state: GameState, play: EncodedPlay, listed: ReadonlyArray<RunnerOrigin>,
  batter: string = state.plateAppearance.batter,
) => decoded(decodeRawPlayLine({
  inning: state.inning, side: Team.enums.VisitingTeam, batter, pitches: [],
  play: { ...without(play, "assertedBatter"), listed },
}))

export const normalize = (state: GameState, line: RawPlayLine) =>
  Option.match(line.play, {
    onNone: () => assert.fail("the fixture must decode a stated play"),
    onSome: (stated) => normalizePlay(state, stated, line),
  })

export const ref = eventRef("99@A#0")

export const expectNormalized = (
  state: GameState, input: EncodedPlay, listed: ReadonlyArray<RunnerOrigin>,
  expected: EncodedPlay, score: string,
) => {
  const actual = normalize(state, lineOf(state, input, listed))
  expect(actual).toEqual(Result.succeed(typed(expected)))
  const replay = Result.flatMap(actual, (event) =>
    step(state, { ref, event, versions: [ref.version] }))
  expect(Result.map(replay, (each) => view(each.after).score))
    .toEqual(Result.succeed(score))
}

export const expectNotDerivable = (
  state: GameState, input: EncodedPlay, listed: ReadonlyArray<RunnerOrigin>,
) => {
  const line = lineOf(state, input, listed)
  expect(normalize(state, line)).toEqual(
    Result.fail(new PlayOrderNotDerivable({ rawLine: line })),
  )
}
