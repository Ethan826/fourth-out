// What the strict decoder of a game event refuses, range layer (T03,
// property 1; coordinator rulings 3 and F6): a slot outside 1 to 9, an
// order below 1, a count outside 0-0 to 3-2, and fractional or negative
// numbers, with the accepted endpoints beside them. The setup's ranges
// are in `setup.test.ts`.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { decodeGameEvent } from "../../src/domain/events.ts"
import {
  observedCountControl,
  outOutcome,
  substitutionControl,
} from "../support/controls.ts"
import { refused, withOutcome } from "../support/event-refusals.ts"

/** Whether the strict decoder accepts an event. */
const accepted = (input: unknown) => Result.isSuccess(decodeGameEvent(input))

describe("range", () => {
  it.each([0, 10, 1.5, -1])("slot %d", (slot) => {
    expect(refused({ ...substitutionControl, slot })).toEqual([["slot"]])
  })

  it.each([1, 9])("slot %d decodes", (slot) => {
    expect(accepted({ ...substitutionControl, slot })).toBe(true)
  })

  it.each([0, -1, 1.5])("order %d", (order) => {
    expect(
      refused(withOutcome(Base.enums.First, { ...outOutcome, order })),
    ).toEqual([["runners", Base.enums.First, "order"]])
  })

  it("order 1 decodes", () => {
    expect(
      accepted(withOutcome(Base.enums.First, { ...outOutcome, order: 1 })),
    ).toBe(true)
  })

  it.each([
    ["4 balls", { balls: 4 }, "balls"],
    ["3 strikes", { strikes: 3 }, "strikes"],
    ["-1 balls", { balls: -1 }, "balls"],
    ["1.5 strikes", { strikes: 1.5 }, "strikes"],
  ] as const)("%s", (_, count, field) => {
    expect(refused({ ...observedCountControl, ...count })).toEqual([[field]])
  })

  it("0-0 and 3-2 decode", () => {
    expect(accepted({ ...observedCountControl, balls: 0, strikes: 0 })).toBe(true)
    expect(accepted(observedCountControl)).toBe(true)
  })
})
