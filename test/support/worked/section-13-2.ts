// Design section 13.2: a caught stealing for the third out, with the
// batter at the plate. Stored entries only.
import { Base } from "../../../src/domain/bases.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../../src/domain/pitch.ts"
import {
  BatterResult,
  RunnerPlayKind,
  RunnerPlayTiming,
} from "../../../src/domain/plays.ts"
import { FieldingPosition } from "../../../src/domain/positions.ts"
import { batterPlay, pitch, recordEntry, runnerPlay } from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** `1@A` to `7@A`: D1 `K`, D2 `63`, D3 `S8`, then D4's pitches. */
export const caughtStealing: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry(
    "2@A",
    "1@A",
    "1@A",
    batterPlay(BatterResult.enums.Strikeout, "d1"),
  ),
  recordEntry(
    "3@A",
    "2@A",
    "2@A",
    batterPlay(BatterResult.enums.FieldedOut, "d2", {
      fielders: [
        FieldingPosition.enums.Shortstop,
        FieldingPosition.enums.FirstBase,
      ],
    }),
  ),
  recordEntry(
    "4@A",
    "3@A",
    "3@A",
    batterPlay(BatterResult.enums.Single, "d3", {
      fielders: [FieldingPosition.enums.CenterField],
    }),
  ),
  recordEntry("5@A", "4@A", "4@A", pitch(PitchOutcome.enums.Ball)),
  recordEntry("6@A", "5@A", "5@A", pitch(PitchOutcome.enums.CalledStrike)),
  recordEntry(
    "7@A",
    "6@A",
    "6@A",
    pitch(PitchOutcome.enums.Ball, { runnerGoing: true }),
    runnerPlay(
      [
        {
          _tag: RunnerPlayKind.enums.CaughtStealing,
          base: Base.enums.Second,
          fielders: [
            FieldingPosition.enums.Catcher,
            FieldingPosition.enums.SecondBase,
          ],
        },
      ],
      RunnerPlayTiming.enums.OnPitch,
    ),
  ),
]
