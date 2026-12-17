// Design section 13.3: a plate appearance paused at 2-1 on device A,
// handed off, and finished on device B. Stored entries only.
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../../src/domain/pitch.ts"
import { BatterResult } from "../../../src/domain/plays.ts"
import { FieldingPosition } from "../../../src/domain/positions.ts"
import {
  batterPlay,
  correctEntry,
  pitch,
  recordEntry,
} from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** Device A's entries, `1@A` to `5@A`: the handoff file's content. */
export const onDeviceA: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", pitch(PitchOutcome.enums.Ball)),
  recordEntry("3@A", "2@A", "2@A", pitch(PitchOutcome.enums.CalledStrike)),
  recordEntry("4@A", "3@A", "3@A", pitch(PitchOutcome.enums.CalledStrike)),
  correctEntry("5@A", "4@A", "4@A", pitch(PitchOutcome.enums.Ball)),
]

/** `6@B`: the foul, anchored on `4@A` with parent `5@A`. */
export const foulOnB = recordEntry(
  "6@B",
  "5@A",
  "4@A",
  pitch(PitchOutcome.enums.Foul),
)

/** The whole ledger after device B's two records. */
export const handedOff: ReadonlyArray<EncodedGameEntry> = [
  ...onDeviceA,
  foulOnB,
  recordEntry(
    "7@B",
    "6@B",
    "6@B",
    pitch(PitchOutcome.enums.InPlay),
    batterPlay(BatterResult.enums.Single, "d1", {
      fielders: [FieldingPosition.enums.CenterField],
    }),
  ),
]
