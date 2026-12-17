import { describe, expect, it } from "@effect/vitest"
import { Array as Arr } from "effect"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import { LedgerRefusalOrder } from "../../src/features/refusal-order.ts"
import {
  MissingReference,
  ReferenceNotEarlier,
  type LedgerRefusal,
} from "../../src/features/refusals.ts"
import { ref } from "../support/ledger.ts"

const parent = {
  entry: ref("3@A"),
  missing: ref("2@A"),
  role: ReferenceRole.enums.Parent,
}

const expectOrder = (first: LedgerRefusal, second: LedgerRefusal) => {
  expect(Arr.sort([second, first], LedgerRefusalOrder)).toEqual([first, second])
}

describe("reported refusal order", () => {
  it("breaks a tie on identifiers and role by tag", () => {
    expectOrder(
      new MissingReference(parent),
      new ReferenceNotEarlier({
        entry: parent.entry,
        reference: parent.missing,
        role: parent.role,
      }),
    )
  })

  it("breaks a tie on tag and role by identifier", () => {
    expectOrder(
      new MissingReference(parent),
      new MissingReference({ ...parent, missing: ref("2@B") }),
    )
  })

  it("breaks a tie on tag and identifiers by role", () => {
    expectOrder(
      new MissingReference(parent),
      new MissingReference({ ...parent, role: ReferenceRole.enums.Anchor }),
    )
  })
})
