// Design section 13.7: undo of a correction, and undo across a handoff.
// Stored entries only.
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../../src/domain/pitch.ts"
import {
  correctEntry,
  pitch,
  recordEntry,
  retractEntry,
} from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** The ledger `1@A` to `10@A`, with `7@B` written between A's acts. */
export const undoAcrossHandoff: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", pitch(PitchOutcome.enums.Ball)),
  recordEntry("3@A", "2@A", "2@A", pitch(PitchOutcome.enums.CalledStrike)),
  recordEntry("4@A", "3@A", "3@A", pitch(PitchOutcome.enums.Foul)),
  correctEntry("5@A", "4@A", "4@A", pitch(PitchOutcome.enums.Ball)),
  retractEntry("6@A", "5@A", "3@A"),
  recordEntry("7@B", "6@A", "4@A", pitch(PitchOutcome.enums.Ball)),
  retractEntry("8@A", "7@B", "7@B", true),
  retractEntry("9@A", "8@A", "6@A", true),
  retractEntry("10@A", "9@A", "5@A", true),
]
