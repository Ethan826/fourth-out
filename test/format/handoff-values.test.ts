import { expect, it } from "@effect/vitest"
import { Array as Arr, Equal } from "effect"
import { decodeGameEntry } from "../../src/domain/game-ledger.ts"
import { decodeLedger } from "../../src/format/handoff/index.ts"
import { success } from "../support/decisions.ts"
import { handoffText } from "../support/handoff.ts"
import { samples, wireEntry } from "../support/handoff-schema.ts"
import { decoded } from "../support/issues.ts"

const cases = samples(wireEntry)
const batches = Arr.chunksOf(cases, 200)

it("P20 pins the number of distinct one-field variations", () => {
  expect(cases).toHaveLength(5608)
  expect(new Set(cases.map((value) => JSON.stringify(value))).size)
    .toBe(cases.length)
})

it.each(batches.map((batch, index) => ({ batch, index })))(
  "P20 round-trips one-field variations in batch $index", ({ batch }) => {
    const read = (entry: unknown) => decoded(decodeGameEntry(entry))
    const entries = batch.map(read)
    const file = handoffText(entries)
    const lines = file.split("\n").slice(1, -2)
    expect(new Set(lines).size).toBe(entries.length)
    expect(Equal.equals(success(decodeLedger(file)), entries)).toBe(true)
  },
)
