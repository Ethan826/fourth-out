// The shape checks of phase 2 (design section 6.3, checks 3 to 6), each
// on its own case (claim L7), with the whole diagnostic asserted under
// every permutation of the ledger. Includes claim L11's two parents.
import { describe, expect, it } from "@effect/vitest"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import {
  AnchorNotEvent,
  Fork,
  MissingParent,
  MissingReference,
  MultipleParents,
  MultipleRoots,
  SetupMissing,
  SetupNotRoot,
  TargetKindMismatch,
} from "../../src/features/fold.ts"
import {
  correct,
  eventsContent,
  record,
  ref,
  refusalsOf,
  retract,
  setup,
} from "../support/ledger.ts"
import { expectRefused } from "../support/refused.ts"

const s1 = setup("1@A")
const r2 = record("2@A", "1@A", "1@A", "a ball")

describe("one root, and it is the setup", () => {
  it("the empty collection lacks a setup and nothing else", () => {
    expect(refusalsOf([])).toEqual([new SetupMissing()])
  })

  it("a nonempty ledger with no setup", () => {
    expectRefused(
      [record("2@A", "1@A", "1@A", "x")],
      [
        new MissingReference({
          entry: ref("2@A"),
          role: ReferenceRole.enums.Parent,
          missing: ref("1@A"),
        }),
        new MissingReference({
          entry: ref("2@A"),
          role: ReferenceRole.enums.Anchor,
          missing: ref("1@A"),
        }),
        new SetupMissing(),
      ],
    )
  })

  it("two roots", () => {
    expectRefused(
      [s1, setup("1@B")],
      [new MultipleRoots({ roots: [ref("1@A"), ref("1@B")] })],
    )
  })

  it("a setup with a parent", () => {
    expectRefused(
      [s1, setup("2@A", "lineup", ["1@A"])],
      [new SetupNotRoot({ entry: ref("2@A") })],
    )
  })

  it("a record without a parent", () => {
    expectRefused(
      [s1, record("2@A", [], "1@A", "x")],
      [new MissingParent({ entry: ref("2@A") })],
    )
  })
})

describe("one parent, and no fork", () => {
  it("two parents, in either order, with the fork they come from (L11)", () => {
    const branchA = record("2@A", "1@A", "1@A", "x")
    const branchB = record("2@B", "1@A", "1@A", "y")
    const expected = [
      new MultipleParents({
        entry: ref("3@A"),
        parents: [ref("2@A"), ref("2@B")],
      }),
      new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("2@B")] }),
    ]
    expectRefused(
      [s1, branchA, branchB, record("3@A", ["2@B", "2@A"], "2@A", "z")],
      expected,
    )
    expectRefused(
      [
        s1,
        branchA,
        branchB,
        record("3@A", ["2@B", "2@A"], "2@A", "z"),
        record("3@A", ["2@A", "2@B"], "2@A", "z"),
      ],
      expected,
    )
  })

  it("a fork with branches of equal length, sharing a counter", () => {
    expectRefused(
      [s1, record("2@A", "1@A", "1@A", "x"), record("2@B", "1@A", "1@A", "y")],
      [new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("2@B")] })],
    )
  })

  it("a fork with branches of different lengths", () => {
    expectRefused(
      [
        s1,
        record("2@A", "1@A", "1@A", "x"),
        record("2@B", "1@A", "1@A", "y"),
        record("3@B", "2@B", "2@B", "z"),
        record("4@B", "3@B", "3@B", "w"),
      ],
      [new Fork({ parent: ref("1@A"), children: [ref("2@A"), ref("2@B")] })],
    )
  })

  it("a fork whose branch heads have different counters", () => {
    expectRefused(
      [
        s1,
        r2,
        record("3@A", "2@A", "2@A", "x"),
        record("5@B", "2@A", "2@A", "y"),
        record("6@B", "5@B", "5@B", "z"),
      ],
      [new Fork({ parent: ref("2@A"), children: [ref("3@A"), ref("5@B")] })],
    )
  })

  it("a fork with three children", () => {
    expectRefused(
      [
        s1,
        record("2@A", "1@A", "1@A", "x"),
        record("2@B", "1@A", "1@A", "y"),
        record("2@C", "1@A", "1@A", "z"),
      ],
      [
        new Fork({
          parent: ref("1@A"),
          children: [ref("2@A"), ref("2@B"), ref("2@C")],
        }),
      ],
    )
  })
})

describe("anchors and targets of the right kinds", () => {
  it("an anchor on a correction", () => {
    expectRefused(
      [
        s1,
        r2,
        correct("3@A", "2@A", "2@A", eventsContent("x")),
        record("4@A", "3@A", "3@A", "y"),
      ],
      [new AnchorNotEvent({ entry: ref("4@A"), anchor: ref("3@A") })],
    )
  })

  it("an anchor on a retraction", () => {
    expectRefused(
      [s1, r2, retract("3@A", "2@A", "2@A"), record("4@A", "3@A", "3@A", "y")],
      [new AnchorNotEvent({ entry: ref("4@A"), anchor: ref("3@A") })],
    )
  })

  it("a retraction that targets the setup", () => {
    expectRefused(
      [s1, retract("2@A", "1@A", "1@A")],
      [new TargetKindMismatch({ entry: ref("2@A"), target: ref("1@A") })],
    )
  })

  it("a correction that targets a retraction", () => {
    expectRefused(
      [
        s1,
        r2,
        retract("3@A", "2@A", "2@A"),
        correct("4@A", "3@A", "3@A", eventsContent("x")),
      ],
      [new TargetKindMismatch({ entry: ref("4@A"), target: ref("3@A") })],
    )
  })
})
