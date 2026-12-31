// Phase 3's work is at most quadratic in the number of entries (task,
// ruling 7; review finding mxphwa8j-7ieuoa:F1). The ledger is the
// reviewer's: device A writes a batch of records, A and B write nested
// retractions, and then A and B undo the retractions newest first.
// The checks of one undo share the statuses of overlapping retractions.
//
// The bound is asserted without a clock: the test counts how often phase
// 3 looks up an entry's retractors, which it does once for each step of
// working out what is in force, at two sizes, and compares the growth.
import { describe, expect, it } from "@effect/vitest"
import { actRefusals } from "../../src/features/acts.ts"
import { indexOf } from "../../src/features/sealed.ts"
import { retractorsIn } from "../../src/features/standing.ts"
import {
  checkedOf,
  gameOf,
  record,
  ref,
  retract,
  setup,
  undo,
  type TestEntry,
} from "../support/ledger.ts"

/** The identifier written for `counter` on `device`. */
const at = (counter: number, device: string) => `${String(counter)}@${device}`

/**
 * The reviewer's ledger at size `size`: a setup, `size` records by A, one
 * more record by A, a chain of `2 * size + 1` nested retractions starting
 * with B, and `2 * size + 1` undos by A and B of the chain, newest first.
 * Every entry's
 * parent is the one before it.
 */
const reviewersLedger = (size: number): Array<TestEntry> => {
  const entries: Array<TestEntry> = [setup("1@A")]
  const last = () => entries[entries.length - 1]?.id ?? ref("1@A")
  const parent = () => `${String(last().counter)}@${last().device}`
  const next = () => last().counter + 1
  for (let index = 0; index < size + 1; index += 1) {
    entries.push(record(at(next(), "A"), parent(), parent(), String(index)))
  }
  for (let index = 0; index < 2 * size + 1; index += 1) {
    const device = index % 2 === 0 ? "B" : "A"
    entries.push(retract(at(next(), device), parent(), parent()))
  }
  for (let index = 0; index < 2 * size + 1; index += 1) {
    const device = index % 2 === 0 ? "A" : "B"
    const targetDevice = index % 2 === 0 ? "B" : "A"
    entries.push(undo(at(next(), device), parent(),
      at(3 * size + 3 - index, targetDevice)))
  }
  return entries
}

/** How many retractor lookups phase 3 makes on the reviewer's ledger. */
const lookupsAt = (size: number): number => {
  const index = indexOf(checkedOf(reviewersLedger(size)))
  const lookup = retractorsIn(index)
  let lookups = 0
  const found = actRefusals(index, (key) => {
    lookups += 1
    return lookup(key)
  })
  expect(found.refusals).toEqual([])
  return lookups
}

describe("phase 3 on the reviewer's ledger", () => {
  it("does quadratic work: doubling the ledger at most quadruples it", () => {
    const small = lookupsAt(20)
    const large = lookupsAt(40)
    expect(large / small).toBeLessThan(4.5)
  })

  it("folds a large instance to the game it holds", () => {
    const size = 200
    const game = gameOf(reviewersLedger(size))
    expect(game.events.map(({ event }) => event))
      .toEqual(Array.from({ length: 201 }, (_, index) => String(index)))
    expect(game.head).toEqual(ref("1004@A"))
  })
})
