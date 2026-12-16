// Design section 13.1, box 4: a passed ball, then Murray's intentional
// walk. Stored entries only (coordinator ruling F4): the first ledger,
// its correction `10@A` of `9@A`, and the signaled-walk variant.
import { Bases } from "../../../src/domain/bases.ts"
import { PitchOutcomes } from "../../../src/domain/pitch.ts"
import {
  BatterResults,
  RunnerPlayKinds,
  RunnerPlayTimings,
} from "../../../src/domain/plays.ts"
import { FieldingPositions } from "../../../src/domain/positions.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import {
  batterPlay,
  correctEntry,
  pitch,
  reached,
  recordEntry,
  runnerPlay,
} from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** The intentional ball of the illustrative pitches. */
const intentionalBall = pitch(PitchOutcomes.IntentionalBall)

/** `1@A` to `7@A`: the prefix that gives the state of ruling C1. */
export const prefix: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", batterPlay(BatterResults.Strikeout, "d1")),
  recordEntry(
    "3@A",
    "2@A",
    "2@A",
    batterPlay(BatterResults.FieldedOut, "d2", {
      fielders: [FieldingPositions.Shortstop, FieldingPositions.FirstBase],
    }),
  ),
  recordEntry(
    "4@A",
    "3@A",
    "3@A",
    batterPlay(BatterResults.FieldedOut, "d3", {
      fielders: [FieldingPositions.CenterField],
    }),
  ),
  recordEntry(
    "5@A",
    "4@A",
    "4@A",
    batterPlay(BatterResults.Strikeout, "bumba001"),
  ),
  recordEntry(
    "6@A",
    "5@A",
    "5@A",
    batterPlay(BatterResults.Single, "b2", {
      fielders: [FieldingPositions.SecondBase],
    }),
  ),
  recordEntry(
    "7@A",
    "6@A",
    "6@A",
    batterPlay(BatterResults.Single, "b3", {
      fielders: [FieldingPositions.LeftField],
      runners: { [Bases.First]: reached(Bases.Second) },
    }),
  ),
]

/** `8@A`: the intentional ball and the passed ball, as one act. */
export const passedBall = recordEntry(
  "8@A",
  "7@A",
  "7@A",
  intentionalBall,
  runnerPlay(
    [{ _tag: RunnerPlayKinds.PassedBall, fielders: [] }],
    RunnerPlayTimings.OnPitch,
    {
      [Bases.Second]: reached(Bases.Third),
      [Bases.First]: reached(Bases.Second),
    },
  ),
)

/** Murray's intentional walk, on four pitched balls. */
const walk = batterPlay(BatterResults.IntentionalWalk, "murre001")

/** `9@A`: three intentional balls and the walk. */
export const intentionalWalk = recordEntry(
  "9@A",
  "8@A",
  "8@A",
  intentionalBall,
  intentionalBall,
  intentionalBall,
  walk,
)

/** The first ledger, `1@A` to `9@A`. */
export const boxFour: ReadonlyArray<EncodedGameEntry> = [
  ...prefix,
  passedBall,
  intentionalWalk,
]

/** The first ledger and `10@A`, which puts a called strike inside `9@A`. */
export const boxFourCorrected: ReadonlyArray<EncodedGameEntry> = [
  ...boxFour,
  correctEntry(
    "10@A",
    "9@A",
    "9@A",
    intentionalBall,
    pitch(PitchOutcomes.CalledStrike),
    intentionalBall,
    intentionalBall,
    walk,
  ),
]

/** The plate appearance under current rules: a ball, a strike, the signal. */
export const signaledWalk: ReadonlyArray<EncodedGameEntry> = [
  ...prefix,
  recordEntry("8@A", "7@A", "7@A", pitch(PitchOutcomes.Ball)),
  recordEntry("9@A", "8@A", "8@A", pitch(PitchOutcomes.CalledStrike)),
  recordEntry(
    "10@A",
    "9@A",
    "9@A",
    batterPlay(BatterResults.IntentionalWalkSignaled, "murre001"),
  ),
]
