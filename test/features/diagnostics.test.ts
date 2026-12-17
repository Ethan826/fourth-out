// The worked diagnostics D1 and D2 of design section 6.3 (claim L3): each
// is the same in the original order, reversed, and in 200 generated
// orders, with and without repeats (coordinator ruling F8).
import { describe, expect, it } from "@effect/vitest"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import {
  IdentifierConflict,
  MissingReference,
  MultipleRoots,
  type LedgerRefusal,
} from "../../src/features/fold.ts"
import {
  correct,
  eventsContent,
  eventsOf,
  record,
  ref,
  refusalsOf,
  setup,
  type TestEntry,
} from "../support/ledger.ts"
import { ordersOf } from "../support/orders.ts"

/** Section 13.1's ledger, `1@A` to `9@A`. */
const boxFour: ReadonlyArray<TestEntry> = [
  setup("1@A"),
  record("2@A", "1@A", "1@A", "D1 K"),
  record("3@A", "2@A", "2@A", "D2 63"),
  record("4@A", "3@A", "3@A", "D3 8"),
  record("5@A", "4@A", "4@A", "Bumbry K"),
  record("6@A", "5@A", "5@A", "Dwyer S4"),
  record("7@A", "6@A", "6@A", "Lowenstein S7.1-2"),
  record("8@A", "7@A", "7@A", "intentional ball", "passed ball"),
  record("9@A", "8@A", "8@A", "I", "I", "I", "intentional walk"),
]

/** Section 13.3's ledger, `1@A` to `7@B`. */
const pausedAtTwoOne: ReadonlyArray<TestEntry> = [
  setup("1@A"),
  record("2@A", "1@A", "1@A", "a ball"),
  record("3@A", "2@A", "2@A", "called strike"),
  record("4@A", "3@A", "3@A", "called strike"),
  correct("5@A", "4@A", "4@A", eventsContent("a ball")),
  record("6@B", "5@A", "4@A", "a foul"),
  record("7@B", "6@B", "6@B", "in play", "a single"),
]

/** Asserts `expected` for `entries` in every order of `ordersOf`. */
const expectDiagnostic = (
  entries: ReadonlyArray<TestEntry>,
  expected: ReadonlyArray<LedgerRefusal>,
) => {
  for (const order of ordersOf(entries)) {
    expect(refusalsOf(order)).toEqual(expected)
  }
}

describe("the diagnostics of section 6.3", () => {
  it("the ledgers of sections 13.1 and 13.3 fold", () => {
    expect(eventsOf(boxFour).length).toBe(12)
    expect(eventsOf(pausedAtTwoOne)).toEqual([
      "a ball",
      "called strike",
      "a ball",
      "a foul",
      "in play",
      "a single",
    ])
  })

  it("D1: a conflict does not hide a missing anchor", () => {
    expectDiagnostic(
      [
        ...boxFour,
        record("4@A", "3@A", "3@A", "D3 9"),
        record("10@A", "9@A", "99@C", "Ripken"),
      ],
      [
        new IdentifierConflict({ id: ref("4@A") }),
        new MissingReference({
          entry: ref("10@A"),
          role: ReferenceRole.enums.Anchor,
          missing: ref("99@C"),
        }),
      ],
    )
  })

  it("D2: two setups with no parents are both listed", () => {
    expectDiagnostic(
      [...pausedAtTwoOne, setup("1@B"), record("2@B", "1@B", "1@B", "a ball")],
      [new MultipleRoots({ roots: [ref("1@A"), ref("1@B")] })],
    )
  })
})
