// The orders the diagnostics and worked examples are folded in
// (coordinator ruling F8): the original and reversed orders appear with
// and without repeats, and the repeated variants keep those orders.
import { describe, expect, it } from "@effect/vitest"
import { ordersOf, repeatedInPlace, shuffled } from "./orders.ts"

/** The order in which distinct items first appear. */
const firstAppearances = (order: ReadonlyArray<string>) => [
  ...new Set(order),
]

describe("ordersOf", () => {
  const entries = ["a", "b", "c", "d", "e"]
  const orders = ordersOf(entries)

  it("holds the original and the reverse, each without repeats", () => {
    expect(orders).toContainEqual(entries)
    expect(orders).toContainEqual([...entries].reverse())
  })

  it("holds the original and the reverse with repeats, in their order", () => {
    expect(orders).toContainEqual(["a", "a", "b", "c", "c", "d", "e", "e"])
    expect(orders).toContainEqual(["e", "e", "d", "c", "c", "b", "a", "a"])
  })

  it("repeats every other entry in place, keeping the order given", () => {
    const repeated = repeatedInPlace(entries, 1)
    expect(repeated).toEqual(["a", "b", "b", "c", "d", "d", "e"])
    expect(firstAppearances(repeated)).toEqual(entries)
  })

  it("gives at least 90 of the 120 orders of five in 200 shuffles", () => {
    const shuffles = Array.from({ length: 200 }, (_, seed) =>
      shuffled(entries, seed),
    )
    const distinct = new Set(shuffles.map((order) => order.join("")))
    expect(distinct.size).toBeGreaterThanOrEqual(90)
    expect(
      entries.filter((entry) => shuffles.some((order) => order[0] === entry)),
    ).toEqual(entries)
  })

  it("gives 202 orders without repeats and 202 with them", () => {
    const withRepeats = orders.filter(
      (order) => new Set(order).size < order.length,
    )
    expect(orders.length).toBe(404)
    expect(withRepeats.length).toBe(202)
  })
})
