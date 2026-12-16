// Helpers of the refusal cases of the event decoder (T03, property 1;
// coordinator ruling F6): where the decoder refuses an input, the
// controls with one fact changed, and the vocabulary layer's cases.
import { Bases } from "../../src/domain/bases.ts"
import { decodeGameEvent } from "../../src/domain/events.ts"
import {
  batterPlayControl,
  gameCalledControl,
  homeOutcome,
  outOutcome,
  pickoffThrowControl,
  pitchControl,
  runnerPlayControl,
  substitutionControl,
} from "./controls.ts"
import { refusedAt } from "./issues.ts"

/** Where the strict decoder refuses an event: the path of each issue. */
export const refused = (input: unknown) => refusedAt(decodeGameEvent(input))

/** The batter play with one runner's outcome replaced. */
export const withOutcome = (origin: string, outcome: unknown) => ({
  ...batterPlayControl,
  runners: { ...batterPlayControl.runners, [origin]: outcome },
})

/** The runner play with its parts replaced by the one part given. */
export const withPart = (part: unknown) => ({
  ...runnerPlayControl,
  parts: [part],
})

/** The batter play with the one part given alongside. */
export const alongside = (part: unknown) => ({
  ...batterPlayControl,
  alongside: [part],
})

/** A vocabulary, an event with an unknown value of it, and the path. */
type VocabularyCase = readonly [string, unknown, ReadonlyArray<PropertyKey>]

/**
 * One event per vocabulary that an event holds, with an unknown value in
 * a field of that vocabulary, and the whole path of the refusal. An
 * unknown tag is reported at the tagged value itself (ruling R2).
 */
export const vocabularyCases: ReadonlyArray<VocabularyCase> = [
  ["GameEventKinds", { ...pitchControl, _tag: "pitches" }, []],
  ["Teams", { ...substitutionControl, team: "awayTeam" }, ["team"]],
  ["Bases", { ...pickoffThrowControl, base: "fourth" }, ["base"]],
  ["PlateBases", withOutcome(Bases.First, { ...outOutcome, at: "plate" }), ["runners", Bases.First, "at"]],
  ["RunnerOrigins", { ...batterPlayControl, runners: { pinch: homeOutcome } }, ["runners", "pinch"]],
  ["DestinationKinds", withOutcome(Bases.First, { ...homeOutcome, _tag: "scored" }), ["runners", Bases.First]],
  ["FieldingPositions", { ...batterPlayControl, fielders: ["rover"] }, ["fielders", 0]],
  ["SubstitutionRoles", { ...substitutionControl, role: { _tag: "pinchBunter" } }, ["role"]],
  ["PitchOutcomes", { ...pitchControl, outcome: "spitball" }, ["outcome"]],
  ["RunnerPlayKinds", withPart({ _tag: "hiddenBall", fielders: [] }), ["parts", 0]],
  ["RunnerPlayTimings", { ...runnerPlayControl, timing: "afterPitch" }, ["timing"]],
  ["BatterResults", { ...batterPlayControl, result: "bunt" }, ["result"]],
  ["BattedBallTypes", { ...batterPlayControl, battedBall: { type: "liner" } }, ["battedBall", "type"]],
  ["PlayMarks", { ...batterPlayControl, marks: ["bunt"] }, ["marks", 0]],
  ["RunMarks", withOutcome(Bases.Third, { ...homeOutcome, runMark: "earned" }), ["runners", Bases.Third, "runMark"]],
  ["RbiMarks", withOutcome(Bases.Third, { ...homeOutcome, rbi: "maybe" }), ["runners", Bases.Third, "rbi"]],
  ["CallReasons", { ...gameCalledControl, reason: "snow" }, ["reason"]],
]

/**
 * The vocabularies no event holds, each refused by its own test in the
 * vocabulary layer: the setup's rules profile, and the card check's
 * reasons.
 */
export const vocabulariesOutsideEvents = ["RulesProfiles", "IllegalLineupReasons"]
