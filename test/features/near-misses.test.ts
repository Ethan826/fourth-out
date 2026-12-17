// Ledgers that come close to a refusal and must still fold, each with the
// reason it is close, and the effective game they fold to.
import { describe, expect, it } from "@effect/vitest"
import { foldLedger } from "../../src/features/fold.ts"
import {
  correct,
  eventsContent,
  eventsOf,
  gameOf,
  record,
  ref,
  retract,
  setup,
  setupContent,
  show,
  type TestEntry,
  fixtureGame,
} from "../support/ledger.ts"
import { permutations } from "../support/orders.ts"
import {
  begin,
  insertAfter,
  recordAtEnd,
  retractAct,
} from "../support/writer.ts"

/** Asserts that every order of `entries` folds to the events given. */
const expectEvents = (
  entries: ReadonlyArray<TestEntry>,
  expected: ReadonlyArray<string>,
) => {
  for (const order of permutations(entries)) {
    expect(eventsOf(order)).toEqual(expected)
  }
}

const s1 = setup("1@A")
const r2 = record("2@A", "1@A", "1@A", "a ball")

describe("a duplicate is neither a conflict nor a fork", () => {
  const { entries } = insertAfter(
    retractAct(
      recordAtEnd(recordAtEnd(begin(), "A", "a ball"), "A", "strike", "a foul"),
      "A",
      "2@A",
    ),
    "B",
    "2@A",
    "a ball",
  )

  it("an exact copy of one entry changes nothing", () => {
    for (const copied of entries) {
      expect(foldLedger([...entries, copied])).toEqual(foldLedger(entries))
    }
  })

  it("an exact copy of every entry changes nothing", () => {
    expect(foldLedger([...entries, ...entries])).toEqual(foldLedger(entries))
  })

  it("equal copies built separately are one entry", () => {
    expectEvents(
      [s1, r2, record("2@A", "1@A", "1@A", "a ball")],
      ["a ball"],
    )
  })
})

describe("corrections", () => {
  it("of a correction gives the subject a newer version", () => {
    const entries = [
      s1,
      r2,
      correct("3@A", "2@A", "2@A", eventsContent("strike")),
      correct("4@A", "3@A", "3@A", eventsContent("a foul")),
    ]
    expectEvents(entries, ["a foul"])
    expect(gameOf(entries).events.map((each) => show(each.ref.version))).toEqual(
      ["4@A"],
    )
  })

  it("of the setup gives the setup a new version", () => {
    const game = gameOf([
      s1,
      r2,
      correct("3@A", "2@A", "1@A", setupContent("new lineup")),
    ])
    expect(game.setup).toEqual({
      game: fixtureGame,
      entry: ref("1@A"),
      version: ref("3@A"),
      setup: "new lineup",
      versions: [ref("1@A"), ref("3@A")],
    })
  })

  it("written while its target was in force stays legal after it is retracted", () => {
    expectEvents(
      [
        s1,
        r2,
        correct("3@A", "2@A", "2@A", eventsContent("strike")),
        retract("4@A", "3@A", "2@A"),
      ],
      [],
    )
  })
})

describe("retractions of retractions", () => {
  it("each level flips what is in force", () => {
    const base = [s1, r2, retract("3@A", "2@A", "2@A")]
    expectEvents(base, [])
    const second = [...base, retract("4@A", "3@A", "3@A")]
    expectEvents(second, ["a ball"])
    expectEvents([...second, retract("5@A", "4@A", "4@A")], [])
  })
})

describe("game order", () => {
  it("an insert anchored on a retracted entry keeps its place", () => {
    expectEvents(
      [
        s1,
        r2,
        record("3@A", "2@A", "2@A", "a foul"),
        retract("4@A", "3@A", "2@A"),
        record("5@A", "4@A", "2@A", "strike"),
      ],
      ["strike", "a foul"],
    )
  })
})

describe("counters", () => {
  it("a gap between counters is accepted (coordinator ruling F11)", () => {
    expectEvents(
      [setup("2@A"), record("4@A", "2@A", "2@A", "a ball")],
      ["a ball"],
    )
  })
})
