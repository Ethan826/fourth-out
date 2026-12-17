// Helpers of the refusal cases of the event decoder (T03, property 1;
// coordinator ruling F6): where the decoder refuses an input, the
// controls with one fact changed, and the vocabulary layer's cases.
import { Base } from "../../src/domain/bases.ts"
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
  ["GameEventKind", { ...pitchControl, _tag: "pitches" }, []],
  ["Team", { ...substitutionControl, team: "awayTeam" }, ["team"]],
  ["Base", { ...pickoffThrowControl, base: "fourth" }, ["base"]],
  [
    "PlateBase",
    withOutcome(Base.enums.First, { ...outOutcome, at: "plate" }),
    ["runners", Base.enums.First, "at"],
  ],
  [
    "RunnerOrigin",
    { ...batterPlayControl, runners: { pinch: homeOutcome } },
    ["runners", "pinch"],
  ],
  [
    "DestinationKind",
    withOutcome(Base.enums.First, { ...homeOutcome, _tag: "scored" }),
    ["runners", Base.enums.First],
  ],
  [
    "FieldingPosition",
    { ...batterPlayControl, fielders: ["rover"] },
    ["fielders", 0],
  ],
  [
    "SubstitutionRoleTag",
    { ...substitutionControl, role: { _tag: "pinchBunter" } },
    ["role"],
  ],
  ["PitchOutcome", { ...pitchControl, outcome: "spitball" }, ["outcome"]],
  [
    "RunnerPlayKind",
    withPart({ _tag: "hiddenBall", fielders: [] }),
    ["parts", 0],
  ],
  [
    "RunnerPlayTiming",
    { ...runnerPlayControl, timing: "afterPitch" },
    ["timing"],
  ],
  ["BatterResult", { ...batterPlayControl, result: "bunt" }, ["result"]],
  [
    "BattedBallType",
    { ...batterPlayControl, battedBall: { type: "liner" } },
    ["battedBall", "type"],
  ],
  ["PlayMark", { ...batterPlayControl, marks: ["bunt"] }, ["marks", 0]],
  [
    "RunMark",
    withOutcome(Base.enums.Third, { ...homeOutcome, runMark: "earned" }),
    ["runners", Base.enums.Third, "runMark"],
  ],
  [
    "RbiMark",
    withOutcome(Base.enums.Third, { ...homeOutcome, rbi: "maybe" }),
    ["runners", Base.enums.Third, "rbi"],
  ],
  ["CallReason", { ...gameCalledControl, reason: "snow" }, ["reason"]],
]

/**
 * The vocabularies no event holds, each refused by its own test in the
 * vocabulary layer: the setup's rules profile, and the card check's
 * reasons.
 */
export const vocabulariesOutsideEvents = ["RulesProfile", "IllegalLineupReason"]
