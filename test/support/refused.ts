// The assertion every refusal case uses: the whole diagnostic, every field
// included, under every permutation of the ledger (claims L3 and L7).
// Ledgers given to it have at most six entries, so the permutations are
// exhausted (coordinator ruling F8).
import { expect } from "@effect/vitest"
import type { LedgerRefusal } from "../../src/features/fold.ts"
import { refusalsOf, type TestEntry } from "./ledger.ts"
import { permutations } from "./orders.ts"

/** The most entries a ledger here may have, so 720 orders at most. */
const exhaustiveLimit = 6

/** Asserts the whole diagnostic under every order of `entries`. */
export const expectRefused = (
  entries: ReadonlyArray<TestEntry>,
  expected: ReadonlyArray<LedgerRefusal>,
) => {
  expect(entries.length).toBeLessThanOrEqual(exhaustiveLimit)
  for (const order of permutations(entries)) {
    expect(refusalsOf(order)).toEqual(expected)
  }
}
