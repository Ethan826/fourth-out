// Design section 13.2: a caught stealing for the third out, with the
// batter at the plate. Stored entries only.
import { Bases } from "../../../src/domain/bases.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcomes } from "../../../src/domain/pitch.ts"
import {
  BatterResults,
  RunnerPlayKinds,
  RunnerPlayTimings,
} from "../../../src/domain/plays.ts"
import { FieldingPositions } from "../../../src/domain/positions.ts"
import { batterPlay, pitch, recordEntry, runnerPlay } from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** `1@A` to `7@A`: D1 `K`, D2 `63`, D3 `S8`, then D4's pitches. */
export const caughtStealing: ReadonlyArray<EncodedGameEntry> = [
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
    batterPlay(BatterResults.Single, "d3", {
      fielders: [FieldingPositions.CenterField],
    }),
  ),
  recordEntry("5@A", "4@A", "4@A", pitch(PitchOutcomes.Ball)),
  recordEntry("6@A", "5@A", "5@A", pitch(PitchOutcomes.CalledStrike)),
  recordEntry(
    "7@A",
    "6@A",
    "6@A",
    pitch(PitchOutcomes.Ball, { runnerGoing: true }),
    runnerPlay(
      [
        {
          _tag: RunnerPlayKinds.CaughtStealing,
          base: Bases.Second,
          fielders: [FieldingPositions.Catcher, FieldingPositions.SecondBase],
        },
      ],
      RunnerPlayTimings.OnPitch,
    ),
  ),
]
