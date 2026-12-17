// Design section 13.11: the asserted batter after an upstream retraction.
// Stored entries only.
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { BatterResult } from "../../../src/domain/plays.ts"
import { batterPlay, recordEntry, retractEntry } from "../encoded.ts"
import { setupOneA } from "./setup.ts"

/** Device A's ledger: D1's strikeout, then D2's, typed as a raw line. */
export const onDeviceA: ReadonlyArray<EncodedGameEntry> = [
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
    batterPlay(BatterResult.enums.Strikeout, "d2"),
  ),
]

/** The ledger after device B retracts D1's entry, `4@B`. */
export const afterRetraction: ReadonlyArray<EncodedGameEntry> = [
  ...onDeviceA,
  retractEntry("4@B", "3@A", "2@A"),
]
