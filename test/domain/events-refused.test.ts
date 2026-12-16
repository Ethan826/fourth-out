// The refusal matrix of the event decoder (T03, property 1; coordinator
// ruling F6) is split by layer: `events-refused-vocabulary`, `-shape`,
// `-range` and `-combination`. This file checks that the vocabulary layer
// tries every vocabulary of this tranche (coordinator ruling 2), each
// once, so a vocabulary added later cannot go untested.
import { describe, expect, it } from "@effect/vitest"
import {
  vocabulariesOutsideEvents,
  vocabularyCases,
} from "../support/event-refusals.ts"

/** The vocabularies of this tranche, ruling 2. */
const tranche = [
  "GameEventKinds",
  "Teams",
  "Bases",
  "PlateBases",
  "RunnerOrigins",
  "DestinationKinds",
  "FieldingPositions",
  "SubstitutionRoles",
  "IllegalLineupReasons",
  "PitchOutcomes",
  "RunnerPlayKinds",
  "RunnerPlayTimings",
  "BatterResults",
  "BattedBallTypes",
  "PlayMarks",
  "RunMarks",
  "RbiMarks",
  "RulesProfiles",
  "CallReasons",
]

describe("the vocabulary layer covers every vocabulary of the tranche", () => {
  it("each once, in an event or by its own decoder", () => {
    const tried = [...vocabularyCases.map(([name]) => name), ...vocabulariesOutsideEvents]
    expect(tried).toHaveLength(tranche.length)
    expect([...tried].sort()).toEqual([...tranche].sort())
  })
})
