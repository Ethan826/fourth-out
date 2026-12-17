import { Array as Arr } from "effect"
import { expect } from "@effect/vitest"
import {
  decodeGameEntry, type EncodedGameEntry, type GameEntry,
} from "../../src/domain/game-ledger.ts"
import { decodeLedger, encodeLedger } from "../../src/format/handoff/index.ts"
import { success } from "./decisions.ts"
import { recordEntry } from "./encoded.ts"
import { decoded } from "./issues.ts"
import { comment } from "./plays.ts"

/** Decode fixture entries independently of their handoff representation. */
export const readEntry = (entry: EncodedGameEntry): GameEntry =>
  decoded(decodeGameEntry(entry))

/** One fixture entry that does not require a setup to exercise the codec. */
export const note = (text: string, counter = 2): GameEntry =>
  readEntry(recordEntry(`${String(counter)}@A`, "1@A", "1@A", comment(text)))

/** Encode fixture entries and require the nonempty input of section 11.3. */
export const handoffText = (entries: ReadonlyArray<GameEntry>): string => {
  if (!Arr.isReadonlyArrayNonEmpty(entries)) {
    return expect.unreachable("empty handoff fixture")
  }
  return success(encodeLedger(entries))
}

/** Send a fixture through both halves of the handoff (section 11.3). */
export const handoff = (entries: ReadonlyArray<GameEntry>) =>
  success(decodeLedger(handoffText(entries)))
