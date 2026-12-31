// The worked examples of design sections 13.7 and 13.10 with the effective
// sequence asserted after every entry. Each final ledger is folded again in
// its original order, reversed, and in 200 generated orders, with and
// without repeats (coordinator ruling F8).
import { assert, describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { anchorOf } from "../../src/features/fields.ts"
import { CorrectionOfRetracted, foldLedger } from "../../src/features/fold.ts"
import { gameOrder } from "../../src/features/order.ts"
import {
  checkedOf,
  correct,
  eventsContent,
  eventsOf,
  ref,
  refsOf,
  refusalsOf,
  show,
  type TestEntry,
} from "../support/ledger.ts"
import { ordersOf } from "../support/orders.ts"
import {
  begin,
  correctAct,
  insertAfter,
  insertBefore,
  recordAtEnd,
  retractAct,
  undoAct,
  type Writer,
} from "../support/writer.ts"

/** Asserts that every order of `entries` folds as the original does. */
const expectSameInEveryOrder = (entries: ReadonlyArray<TestEntry>) => {
  const expected = foldLedger(entries)
  for (const order of ordersOf(entries)) {
    expect(foldLedger(order)).toEqual(expected)
  }
}

/** The last entry written. */
const lastOf = (writer: Writer): TestEntry | undefined =>
  writer.entries[writer.entries.length - 1]

/** The anchor the last-written entry stored, or "none". */
const lastAnchor = (writer: Writer): string => {
  const last = lastOf(writer)
  return last === undefined
    ? "none"
    : Option.match(anchorOf(last.act), { onNone: () => "none", onSome: show })
}

/** The walk with retracted entries in brackets, setup left out. */
const walkOf = (writer: Writer): string => {
  const shown = new Set(refsOf(writer.entries).map((each) => each.split("#")[0]))
  const written = (id: { readonly counter: number }) => String(id.counter)
  return gameOrder(checkedOf(writer.entries))
    .slice(1)
    .map((id) => (shown.has(show(id)) ? written(id) : `[${written(id)}]`))
    .join(" ")
}

/** Undoes on `device`, and checks that the undo targets `expected`. */
const undoing = (writer: Writer, device: string, expected: string): Writer =>
  Option.match(undoAct(writer, device), {
    onNone: () => assert.fail(`nothing to undo on ${device}`),
    onSome: (next) => {
      expect(lastOf(next)?.act).toMatchObject({ target: ref(expected) })
      return next
    },
  })

/** One act of a worked example and what the tables say after it. */
type Step = readonly [
  at: string,
  act: (writer: Writer) => Writer,
  anchor: string,
  walk: string,
  effective: string,
]

/** Writes `steps` in turn, with one test per step. */
const runSteps = (steps: ReadonlyArray<Step>): Writer =>
  steps.reduce((writer, [at, act, anchor, walk, effective]) => {
    const next = act(writer)
    it(`${at}: anchor ${anchor}, walk ${walk}, effective ${effective}`, () => {
      expect(show(lastOf(next)?.id ?? ref("0@Z"))).toBe(at)
      expect(lastAnchor(next)).toBe(anchor)
      if (walk !== "") expect(walkOf(next)).toBe(walk)
      expect(eventsOf(next.entries).join(" ")).toBe(effective)
    })
    return next
  }, begin())

describe("section 13.7: undo of a correction, and undo across a handoff", () => {
  const final = runSteps([
    ["2@A", (w) => recordAtEnd(w, "A", "B"), "1@A", "", "B"],
    ["3@A", (w) => recordAtEnd(w, "A", "C"), "2@A", "", "B C"],
    ["4@A", (w) => recordAtEnd(w, "A", "F"), "3@A", "", "B C F"],
    ["5@A", (w) => correctAct(w, "A", "4@A", eventsContent("B")), "none", "", "B C B"],
    ["6@A", (w) => retractAct(w, "A", "3@A"), "none", "", "B B"],
    ["7@B", (w) => insertAfter(w, "B", "4@A", "B"), "4@A", "", "B B B"],
    ["8@A", (w) => undoing(w, "A", "7@B"), "none", "", "B B"],
    ["9@A", (w) => undoing(w, "A", "6@A"), "none", "", "B C B"],
    ["10@A", (w) => undoing(w, "A", "5@A"), "none", "", "B C F"],
  ])

  it("ends with the original foul of 4@A", () => {
    expect(refsOf(final.entries)).toEqual(["2@A#0", "3@A#0", "4@A#0"])
  })

  it("folds the same in every order, with repeats", () => {
    expectSameInEveryOrder(final.entries)
  })

  it("refuses a correction of 3@A written while 6@A was in force", () => {
    const upToSix = final.entries.slice(0, 6)
    expect(
      refusalsOf([...upToSix, correct("7@A", "6@A", "3@A", eventsContent("S"))]),
    ).toEqual([
      new CorrectionOfRetracted({ entry: ref("7@A"), target: ref("3@A") }),
    ])
  })

  it("accepts the same correction after 9@A brought 3@A back", () => {
    const upToNine = final.entries.slice(0, 9)
    expect(
      eventsOf([...upToNine, correct("10@A", "9@A", "3@A", eventsContent("S"))]),
    ).toEqual(["B", "S", "B"])
  })
})

describe("section 13.10, first ledger: inserts around the first event and a retracted entry", () => {
  const final = runSteps([
    ["2@A", (w) => recordAtEnd(w, "A", "2"), "1@A", "2", "2"],
    ["3@A", (w) => recordAtEnd(w, "A", "3"), "2@A", "2 3", "2 3"],
    ["4@A", (w) => recordAtEnd(w, "A", "4"), "3@A", "2 3 4", "2 3 4"],
    ["5@A", (w) => insertBefore(w, "A", "3@A", "5"), "2@A", "2 5 3 4", "2 5 3 4"],
    ["6@A", (w) => insertBefore(w, "A", "3@A", "6"), "5@A", "2 5 6 3 4", "2 5 6 3 4"],
    ["7@A", (w) => insertBefore(w, "A", "2@A", "7"), "1@A", "7 2 5 6 3 4", "7 2 5 6 3 4"],
    ["8@A", (w) => retractAct(w, "A", "3@A"), "none", "7 2 5 6 [3] 4", "7 2 5 6 4"],
    ["9@A", (w) => insertBefore(w, "A", "3@A", "9"), "6@A", "7 2 5 6 9 [3] 4", "7 2 5 6 9 4"],
    ["10@A", (w) => insertAfter(w, "A", "3@A", "10"), "3@A", "7 2 5 6 9 [3] 10 4", "7 2 5 6 9 10 4"],
    ["11@A", (w) => insertBefore(w, "A", "10@A", "11"), "3@A", "7 2 5 6 9 [3] 11 10 4", "7 2 5 6 9 11 10 4"],
    ["12@A", (w) => retractAct(w, "A", "8@A"), "none", "7 2 5 6 9 3 11 10 4", "7 2 5 6 9 3 11 10 4"],
  ])

  it("folds the same in every order, with repeats", () => {
    expectSameInEveryOrder(final.entries)
  })
})

describe("section 13.10, second ledger: an insert-after shares X's anchor", () => {
  const final = runSteps([
    ["2@A", (w) => recordAtEnd(w, "A", "2"), "1@A", "2", "2"],
    ["3@A", (w) => recordAtEnd(w, "A", "3"), "2@A", "2 3", "2 3"],
    ["4@A", (w) => insertAfter(w, "A", "2@A", "4"), "2@A", "2 4 3", "2 4 3"],
    ["5@A", (w) => insertBefore(w, "A", "3@A", "5"), "4@A", "2 4 5 3", "2 4 5 3"],
  ])

  it("folds the same in every order, with repeats", () => {
    expectSameInEveryOrder(final.entries)
  })
})
