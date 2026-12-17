// Phase 1 and the reference checks of phase 2 (design sections 6.2 and
// 6.3, checks 1 and 2), each on its own case (claims L5 and L7), with the
// whole diagnostic asserted under every permutation of the ledger.
import { describe, it } from "@effect/vitest"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import {
  Fork,
  IdentifierConflict,
  MissingReference,
  ReferenceCycle,
  ReferenceNotEarlier,
} from "../../src/features/fold.ts"
import {
  correct,
  eventsContent,
  record,
  ref,
  retract,
  setup,
  undo,
} from "../support/ledger.ts"
import { expectRefused } from "../support/refused.ts"

const s1 = setup("1@A")
const r2 = record("2@A", "1@A", "1@A", "a ball")
const r3 = record("3@A", "2@A", "2@A", "strike")
const conflictOn3 = [new IdentifierConflict({ id: ref("3@A") })]

describe("identity: one identifier with two contents", () => {
  it("differs in parents", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@A", "2@A", "x"), record("3@A", "1@A", "2@A", "x")],
      conflictOn3,
    )
  })

  it("differs in act kind", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@A", "2@A", "x"), retract("3@A", "2@A", "2@A")],
      conflictOn3,
    )
  })

  it("differs in anchor", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@A", "2@A", "x"), record("3@A", "2@A", "1@A", "x")],
      conflictOn3,
    )
  })

  it("differs in target", () => {
    expectRefused(
      [s1, r2, r3, retract("4@A", "3@A", "2@A"), retract("4@A", "3@A", "3@A")],
      [new IdentifierConflict({ id: ref("4@A") })],
    )
  })

  it("differs in cause", () => {
    expectRefused(
      [s1, r2, retract("3@A", "2@A", "2@A"), undo("3@A", "2@A", "2@A")],
      conflictOn3,
    )
  })

  it("differs in events", () => {
    expectRefused(
      [s1, r2, record("2@A", "1@A", "1@A", "strike")],
      [new IdentifierConflict({ id: ref("2@A") })],
    )
  })

  it("differs in kind on the only identifier, which hides SetupMissing (F3)", () => {
    expectRefused(
      [s1, record("1@A", [], "1@A", "x")],
      [new IdentifierConflict({ id: ref("1@A") })],
    )
  })

  it("differs in the setup payload", () => {
    expectRefused(
      [s1, setup("1@A", "other lineup"), r2],
      [new IdentifierConflict({ id: ref("1@A") })],
    )
  })

  it("differs in the replacement", () => {
    expectRefused(
      [
        s1,
        r2,
        correct("3@A", "2@A", "2@A", eventsContent("x")),
        correct("3@A", "2@A", "2@A", eventsContent("y")),
      ],
      conflictOn3,
    )
  })

  it("does not hide a defective reference all variants agree on", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@A", "2@C", "x"), record("3@A", "2@A", "2@C", "y")],
      [
        ...conflictOn3,
        new MissingReference({
          entry: ref("3@A"),
          role: ReferenceRole.enums.Anchor,
          missing: ref("2@C"),
        }),
      ],
    )
  })
})

describe("references", () => {
  it("a missing parent", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@C", "2@A", "x")],
      [
        new MissingReference({
          entry: ref("3@A"),
          role: ReferenceRole.enums.Parent,
          missing: ref("2@C"),
        }),
      ],
    )
  })

  it("a missing anchor", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@A", "2@C", "x")],
      [
        new MissingReference({
          entry: ref("3@A"),
          role: ReferenceRole.enums.Anchor,
          missing: ref("2@C"),
        }),
      ],
    )
  })

  it("a missing target", () => {
    expectRefused(
      [s1, r2, retract("3@A", "2@A", "2@C")],
      [
        new MissingReference({
          entry: ref("3@A"),
          role: ReferenceRole.enums.Target,
          missing: ref("2@C"),
        }),
      ],
    )
  })

  it("a self-reference", () => {
    expectRefused(
      [s1, r2, record("3@A", "2@A", "3@A", "x")],
      [new ReferenceCycle({ entries: [ref("3@A")] })],
    )
  })

  it("a two-entry cycle", () => {
    expectRefused(
      [s1, record("2@A", "1@A", "3@A", "x"), record("3@A", "2@A", "2@A", "y")],
      [new ReferenceCycle({ entries: [ref("2@A"), ref("3@A")] })],
    )
  })

  it("a longer cycle", () => {
    expectRefused(
      [
        s1,
        record("2@A", "1@A", "4@A", "x"),
        record("3@A", "2@A", "2@A", "y"),
        record("4@A", "3@A", "3@A", "z"),
      ],
      [new ReferenceCycle({ entries: [ref("2@A"), ref("3@A"), ref("4@A")] })],
    )
  })

  it("a reference to an equal counter outside a cycle", () => {
    expectRefused(
      [s1, r2, record("2@B", "2@A", "2@A", "x")],
      [
        new ReferenceNotEarlier({
          entry: ref("2@B"),
          role: ReferenceRole.enums.Parent,
          reference: ref("2@A"),
        }),
        new ReferenceNotEarlier({
          entry: ref("2@B"),
          role: ReferenceRole.enums.Anchor,
          reference: ref("2@A"),
        }),
      ],
    )
  })

  it("a reference to a larger counter outside a cycle", () => {
    expectRefused(
      [s1, record("2@A", "1@A", "3@B", "x"), record("3@B", "1@A", "1@A", "y")],
      [
        new ReferenceNotEarlier({
          entry: ref("2@A"),
          role: ReferenceRole.enums.Anchor,
          reference: ref("3@B"),
        }),
        new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("3@B")] }),
      ],
    )
  })

  it("a cycle through mixed roles beside a non-earlier reference", () => {
    expectRefused(
      [
        s1,
        record("2@A", "1@A", "4@A", "x"),
        retract("3@A", "2@A", "2@A"),
        record("4@A", "3@A", "2@A", "y"),
        record("4@B", "4@A", "4@A", "z"),
      ],
      [
        new ReferenceCycle({ entries: [ref("2@A"), ref("3@A"), ref("4@A")] }),
        new ReferenceNotEarlier({
          entry: ref("4@B"),
          role: ReferenceRole.enums.Parent,
          reference: ref("4@A"),
        }),
        new ReferenceNotEarlier({
          entry: ref("4@B"),
          role: ReferenceRole.enums.Anchor,
          reference: ref("4@A"),
        }),
      ],
    )
  })
})
