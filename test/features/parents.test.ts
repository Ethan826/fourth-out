// `parents` is a set (coordinator ruling F3): the fold reads it as one in
// every check. A repeated or reordered parent leaves the entry the same
// entry, and the canonical entries hold each parent once. The public
// `Entry` type admits a repeated parent, so the fold cannot rely on the
// schema's refusal of one.
import { describe, expect, it } from "@effect/vitest"
import { Fork, MultipleParents, foldLedger } from "../../src/features/fold.ts"
import {
  gameOf,
  record,
  ref,
  setup,
  type TestEntry,
} from "../support/ledger.ts"
import { permutations } from "../support/orders.ts"
import { expectRefused } from "../support/refused.ts"

const s1 = setup("1@A")
const r2 = record("2@A", "1@A", "1@A", "a ball")
const r2Twice = record("2@A", ["1@A", "1@A"], "1@A", "a ball")
const r3 = record("3@A", "2@A", "2@A", "strike")

/** Asserts that every order of `entries` folds as `like` does. */
const expectFoldsLike = (
  entries: ReadonlyArray<TestEntry>,
  like: ReadonlyArray<TestEntry>,
) => {
  for (const order of permutations(entries)) {
    expect(foldLedger(order)).toEqual(foldLedger(like))
  }
}

describe("a repeated parent is one parent", () => {
  it("folds as the entry with the parent once", () => {
    expectFoldsLike([s1, r2Twice, r3], [s1, r2, r3])
  })

  it("leaves the parent once in the canonical entries", () => {
    expect(gameOf([s1, r2Twice]).entries).toEqual([s1, r2])
  })

  it("is the same entry as the one with the parent once", () => {
    expectFoldsLike([s1, r2Twice, r2, r3], [s1, r2, r3])
  })

  it("lists a child once in a fork", () => {
    expectRefused(
      [s1, r2Twice, record("3@B", "1@A", "1@A", "strike")],
      [new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("3@B")] })],
    )
  })

  it("lists each parent once in MultipleParents", () => {
    expectRefused(
      [s1, r2, record("3@A", ["2@A", "1@A", "2@A"], "2@A", "strike")],
      [
        new MultipleParents({ entry: ref("3@A"), parents: [ref("1@A"), ref("2@A")] }),
        new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("3@A")] }),
      ],
    )
  })
})

describe("reordered parents are the same parents", () => {
  it("make one entry, never a conflict", () => {
    const merge = (parents: ReadonlyArray<string>) =>
      record("3@A", parents, "2@A", "strike")
    expectRefused(
      [s1, r2, merge(["1@A", "2@A"]), merge(["2@A", "1@A", "2@A"])],
      [
        new MultipleParents({ entry: ref("3@A"), parents: [ref("1@A"), ref("2@A")] }),
        new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("3@A")] }),
      ],
    )
  })
})
