// Design section 13.10: inserts around the first event and a retracted
// entry. Each entry's parent is the entry written before it; the anchor
// is the one the section's table stores. Stored entries only.
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../../src/domain/pitch.ts"
import { pitch, recordEntry, retractEntry } from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** A ball. */
const ball = pitch(PitchOutcome.enums.Ball)

/** A foul. */
const foul = pitch(PitchOutcome.enums.Foul)

/** The first ledger, `1@A` to `12@A`. */
export const firstLedger: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", ball),
  recordEntry("3@A", "2@A", "2@A", foul),
  recordEntry("4@A", "3@A", "3@A", foul),
  recordEntry("5@A", "4@A", "2@A", ball),
  recordEntry("6@A", "5@A", "5@A", foul),
  recordEntry("7@A", "6@A", "1@A", ball),
  retractEntry("8@A", "7@A", "3@A"),
  recordEntry("9@A", "8@A", "6@A", foul),
  recordEntry("10@A", "9@A", "3@A", foul),
  recordEntry("11@A", "10@A", "3@A", foul),
  retractEntry("12@A", "11@A", "8@A"),
]

/** The second ledger, the case of finding N2, `1@A` to `5@A`. */
export const secondLedger: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", ball),
  recordEntry("3@A", "2@A", "2@A", pitch(PitchOutcome.enums.CalledStrike)),
  recordEntry("4@A", "3@A", "2@A", ball),
  recordEntry("5@A", "4@A", "4@A", foul),
]
