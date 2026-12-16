// The two opaque ledger types come only from the fold's checks
// (coordinator ruling F4; review finding mxphwa8j-7ieuoa:F2). No
// expression outside src/features/fold.ts yields one: not a spread of a
// checked ledger with a field replaced, not a structurally equal literal.
//
// The type-level cases are checked by `tsc` in `bun run check`: each
// constant's type annotation is the answer of `IsChecked` or
// `IsStructured`, so a wrong answer is a type error. A checked ledger
// itself answers true, which shows that the question can come out true.
import { describe, expect, it } from "@effect/vitest"
import type {
  CheckedLedger,
  StructuredLedger,
} from "../../src/features/fold.ts"
import { gameOrder } from "../../src/features/order.ts"
import {
  indexOf,
  recordVersionsOf,
  setupVersionsOf,
} from "../../src/features/sealed.ts"
import { checkedOf, record, ref, setup } from "../support/ledger.ts"

/** Whether a type is accepted where a checked ledger is required. */
type IsChecked<A> = [A] extends [CheckedLedger<string, string>] ? true : false

/** Whether a type is accepted where a structured ledger is required. */
type IsStructured<A> = [A] extends [StructuredLedger<string, string>]
  ? true
  : false

const checked = checkedOf([setup("1@A"), record("2@A", "1@A", "1@A", "a ball")])
const other = checkedOf([setup("1@B")])

/**
 * A checked ledger seen through its public members only. The house lint
 * refuses a spread of a class instance itself
 * (`@typescript-eslint/no-misused-spread`), so a forger would spread a
 * view like this one; it is what such a spread copies.
 */
const view: { readonly [K in keyof CheckedLedger<string, string>]: CheckedLedger<string, string>[K] } =
  checked

const spread = { ...view }
const spreadWithIndex = { ...view, index: indexOf(other) }
const literal = {
  index: indexOf(other),
  setupVersions: setupVersionsOf(other),
  recordVersions: recordVersionsOf(other, "2@A"),
}

const checkedIsChecked: IsChecked<typeof checked> = true
const checkedIsStructured: IsStructured<typeof checked> = true
const spreadIsChecked: IsChecked<typeof spread> = false
const spreadIsStructured: IsStructured<typeof spread> = false
const replacedIsChecked: IsChecked<typeof spreadWithIndex> = false
const replacedIsStructured: IsStructured<typeof spreadWithIndex> = false
const literalIsChecked: IsChecked<typeof literal> = false
const literalIsStructured: IsStructured<typeof literal> = false

describe("the opaque ledger types", () => {
  it("accept a checked ledger, and no spread or literal (type level)", () => {
    expect([checkedIsChecked, checkedIsStructured]).toEqual([true, true])
    expect([
      spreadIsChecked,
      spreadIsStructured,
      replacedIsChecked,
      replacedIsStructured,
      literalIsChecked,
      literalIsStructured,
    ]).toEqual([false, false, false, false, false, false])
  })

  it("carry none of their state into a spread or an Object.assign copy", () => {
    expect(Object.keys(spread)).toEqual([])
    expect(Object.keys(spreadWithIndex)).toEqual(["index"])
    expect(Object.keys(literal)).toEqual(["index", "setupVersions", "recordVersions"])
    expect(Object.keys(Object.assign({}, checked))).toEqual([])
  })

  it("keep their state through Object.assign onto a checked ledger", () => {
    const target = checkedOf([
      setup("1@A"),
      record("2@A", "1@A", "1@A", "a ball"),
    ])
    Object.assign(target, {
      index: indexOf(other),
      setupVersions: setupVersionsOf(other),
    })
    expect(gameOrder(target)).toEqual([ref("1@A"), ref("2@A")])
    expect(setupVersionsOf(target)).toEqual(setupVersionsOf(checked))
  })
})
