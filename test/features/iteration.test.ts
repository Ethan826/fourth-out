// The fold reads its input through the input's iterator, exactly once
// (coordinator ruling F2; review finding mxpj4fk4-mj5dpp:F1). An array is
// read through its iterator too, never through its indexed elements, so
// an array whose iterator yields other entries folds what it yields.
import { describe, expect, it } from "@effect/vitest"
import { checkLedger, foldLedger } from "../../src/features/fold.ts"
import { gameOf, record, setup, type TestEntry } from "../support/ledger.ts"

const yielded: ReadonlyArray<TestEntry> = [
  setup("1@A"),
  record("2@A", "1@A", "1@A", "a ball"),
]

/** An array holding only the setup whose iterator yields the whole ledger. */
const arrayYieldingMore = (): ReadonlyArray<TestEntry> =>
  Object.freeze(
    Object.assign([setup("1@A")], {
      [Symbol.iterator]: () => yielded[Symbol.iterator](),
    }),
  )

/**
 * An iterable that yields the ledger on its first iteration and nothing
 * after, with a count of how often it was asked for an iterator.
 */
const iterableOnce = () => {
  const counter = { calls: 0 }
  const iterable: Iterable<TestEntry> = {
    [Symbol.iterator]: () => {
      counter.calls += 1
      return (counter.calls === 1 ? yielded : [])[Symbol.iterator]()
    },
  }
  return { iterable, counter }
}

describe("the fold's reading of its input", () => {
  it("folds what an array's iterator yields, not its indexed elements", () => {
    expect(foldLedger(arrayYieldingMore())).toEqual(foldLedger(yielded))
    expect(gameOf(arrayYieldingMore()).events.map((each) => each.event)).toEqual(
      ["a ball"],
    )
  })

  it("folds an input that can be iterated only once, asking once", () => {
    const folded = iterableOnce()
    expect(foldLedger(folded.iterable)).toEqual(foldLedger(yielded))
    expect(folded.counter.calls).toBe(1)
    const checked = iterableOnce()
    expect(checkLedger(checked.iterable)).toEqual(checkLedger(yielded))
    expect(checked.counter.calls).toBe(1)
  })
})
