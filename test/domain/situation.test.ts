import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { sameSituation } from "../../src/domain/situation.ts"
import type { GameState } from "../../src/domain/state.ts"
import { pitch } from "../support/encoded.ts"
import { played, playerId, runner, seeded } from "../support/step.ts"

const { First, Second, Third } = Base.enums
const { HomeTeam, VisitingTeam } = Team.enums
const state = seeded({ bases: { [First]: "v6", [Second]: "v7", [Third]: "v8" } })
const changes: ReadonlyArray<readonly [string, Partial<GameState>]> = [
  ["status", { status: { _tag: GameStatusTag.enums.GameEnded, reason: GameEndReason.enums.Regulation } }],
  ["inning", { inning: 2 }],
  ["half", { half: Half.enums.Bottom }],
  ["outs", { outs: 1 }],
  ["home score", { score: { ...state.score, [HomeTeam]: 1 } }],
  ["visitor score", { score: { ...state.score, [VisitingTeam]: 1 } }],
  ["home slot", { due: { ...state.due, [HomeTeam]: 2 } }],
  ["visitor slot", { due: { ...state.due, [VisitingTeam]: 2 } }],
  ["first base", { bases: { ...state.bases, [First]: Option.some(runner("v9")) } }],
  ["second base", { bases: { ...state.bases, [Second]: Option.some(runner("v9")) } }],
  ["third base", { bases: { ...state.bases, [Third]: Option.some(runner("v9")) } }],
]

it.each(changes)("detects a difference in %s alone", (_name, change) => {
  expect(sameSituation(state, { ...state, ...change })).toBe(false)
})

it("ignores the changed count, pitching stints and a runner's pitcher", () => {
  const pitched = played({ bases: { [First]: "v6", [Second]: "v7", [Third]: "v8" } },
    pitch(PitchOutcome.enums.Ball))
  const changed = {
    ...pitched,
    bases: { ...pitched.bases, [First]: Option.map(pitched.bases[First],
      (each) => ({ ...each, pitcher: Option.some(playerId("d1")) })) },
    plateAppearance: { ...pitched.plateAppearance, pitchers: [{ player: playerId("d1"), count: Option.none() }] },
  }
  expect(sameSituation(state, changed)).toBe(true)
})
