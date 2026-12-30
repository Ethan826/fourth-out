// Phase 3 (design section 6.4): each correction and retraction checked as
// of its writing, each refusal on its own case (claim L7), with the whole
// diagnostic asserted under every permutation of the ledger.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import {
  CorrectionOfRetracted,
  MissingParent,
  ReplacementKindMismatch,
  RetractionOfRetracted,
  UndoNotLatest,
} from "../../src/features/fold.ts"
import {
  correct,
  eventsOf,
  eventsContent,
  record,
  ref,
  retract,
  setup,
  setupContent,
  undo,
} from "../support/ledger.ts"
import { expectRefused } from "../support/refused.ts"

const s1 = setup("1@A")
const r2 = record("2@A", "1@A", "1@A", "a ball")
const r3 = record("3@A", "2@A", "2@A", "strike")
const retracted = retract("3@A", "2@A", "2@A")

describe("corrections", () => {
  it("a correction of a retracted entry", () => {
    expectRefused(
      [s1, r2, retracted, correct("4@A", "3@A", "2@A", eventsContent("x"))],
      [new CorrectionOfRetracted({ entry: ref("4@A"), target: ref("2@A") })],
    )
  })

  it("written while its target was retracted, the target restored later", () => {
    expectRefused(
      [
        s1,
        r2,
        retracted,
        correct("4@A", "3@A", "2@A", eventsContent("x")),
        retract("5@A", "4@A", "3@A"),
      ],
      [new CorrectionOfRetracted({ entry: ref("4@A"), target: ref("2@A") })],
    )
  })

  it("events offered for a setup", () => {
    expectRefused(
      [s1, correct("2@A", "1@A", "1@A", eventsContent("x"))],
      [new ReplacementKindMismatch({ entry: ref("2@A"), target: ref("1@A") })],
    )
  })

  it("a setup offered for events", () => {
    expectRefused(
      [s1, r2, correct("3@A", "2@A", "2@A", setupContent("another lineup"))],
      [new ReplacementKindMismatch({ entry: ref("3@A"), target: ref("2@A") })],
    )
  })

  it("two refusals of one act at once", () => {
    expectRefused(
      [s1, r2, retracted, correct("4@A", "3@A", "2@A", setupContent("another lineup"))],
      [
        new CorrectionOfRetracted({ entry: ref("4@A"), target: ref("2@A") }),
        new ReplacementKindMismatch({ entry: ref("4@A"), target: ref("2@A") }),
      ],
    )
  })

  it("a defect of phase 2 keeps phase 3 from running", () => {
    expectRefused(
      [
        s1,
        r2,
        retracted,
        correct("4@A", "3@A", "2@A", setupContent("another lineup")),
        record("9@Z", [], "1@A", "x"),
      ],
      [new MissingParent({ entry: ref("9@Z") })],
    )
  })
})

describe("retractions and undos", () => {
  it("a retraction of a retracted entry", () => {
    expectRefused(
      [s1, r2, retracted, retract("4@A", "3@A", "2@A")],
      [new RetractionOfRetracted({ entry: ref("4@A"), target: ref("2@A") })],
    )
  })

  it("an undo that skips a newer act", () => {
    expectRefused(
      [s1, r2, r3, undo("4@A", "3@A", "2@A")],
      [
        new UndoNotLatest({
          entry: ref("4@A"),
          target: ref("2@A"),
          expected: Option.some(ref("3@A")),
        }),
      ],
    )
  })

  it("accepts the newest act by another device and refuses the writer's older act", () => {
    const shared = [s1, r2, record("3@B", "2@A", "2@A", "x")]
    expect(eventsOf([...shared, undo("4@A", "3@B", "3@B")]))
      .toEqual(["a ball"])
    expectRefused(
      [...shared, undo("4@A", "3@B", "2@A")],
      [
        new UndoNotLatest({
          entry: ref("4@A"),
          target: ref("2@A"),
          expected: Option.some(ref("3@B")),
        }),
      ],
    )
  })

  it("an undo with no candidate at all", () => {
    expectRefused(
      [s1, r2, undo("3@B", "2@A", "2@A"), undo("4@A", "3@B", "3@B")],
      [
        new UndoNotLatest({
          entry: ref("4@A"),
          target: ref("3@B"),
          expected: Option.none(),
        }),
      ],
    )
  })

  it("reports both refusals when an undo targets a retracted older act", () => {
    expectRefused(
      [setup("1@a"), record("2@a", "1@a", "1@a", "a ball"),
        retract("3@b", "2@a", "2@a"), undo("4@a", "3@b", "2@a")],
      [
        new RetractionOfRetracted({ entry: ref("4@a"), target: ref("2@a") }),
        new UndoNotLatest({
          entry: ref("4@a"), target: ref("2@a"), expected: Option.some(ref("3@b")),
        }),
      ],
    )
  })

  it("an undo that targets an undo", () => {
    expectRefused(
      [s1, r2, r3, undo("4@A", "3@A", "3@A"), undo("5@A", "4@A", "4@A")],
      [
        new UndoNotLatest({
          entry: ref("5@A"),
          target: ref("4@A"),
          expected: Option.some(ref("2@A")),
        }),
      ],
    )
  })
})
