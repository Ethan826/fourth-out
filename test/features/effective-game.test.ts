// The effective game as a whole (design sections 6.1 and 6.8), claim L9's
// two branches, claim L1's separating example, and the helpers of
// force.ts and order.ts on a checked ledger.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DeviceId } from "../../src/domain/ledger.ts"
import {
  inForce,
  undoCandidate,
  versionInForce,
} from "../../src/features/force.ts"
import { entryBefore, gameOrder } from "../../src/features/order.ts"
import {
  checkedOf,
  correct,
  eventsContent,
  eventsOf,
  fixtureGame,
  gameOf,
  record,
  ref,
  retract,
  setup,
  setupContent,
  undo,
} from "../support/ledger.ts"
import { shuffled } from "../support/orders.ts"

const ledger = [
  setup("1@A", "lineup"),
  record("2@A", "1@A", "1@A", "a ball", "passed ball"),
  record("3@B", "2@A", "2@A", "strike"),
  correct("4@A", "3@B", "2@A", eventsContent("a ball", "wild pitch", "a foul")),
  retract("5@A", "4@A", "3@B"),
  correct("6@B", "5@A", "1@A", setupContent("new lineup")),
]

describe("the effective game", () => {
  it("holds the setup, the events with their references, the head and the entries", () => {
    const versions = [ref("2@A"), ref("4@A")]
    const expected = {
      setup: {
        game: fixtureGame,
        entry: ref("1@A"),
        version: ref("6@B"),
        setup: "new lineup",
        versions: [ref("1@A"), ref("6@B")],
      },
      events: [
        { ref: { entry: ref("2@A"), version: ref("4@A"), item: 0 }, event: "a ball", versions },
        { ref: { entry: ref("2@A"), version: ref("4@A"), item: 1 }, event: "wild pitch", versions },
        { ref: { entry: ref("2@A"), version: ref("4@A"), item: 2 }, event: "a foul", versions },
      ],
      head: ref("6@B"),
      entries: ledger,
    }
    for (let seed = 0; seed < 20; seed += 1) {
      expect(gameOf(shuffled(ledger, seed))).toEqual(expected)
    }
  })

  it("lists each entry's parents in the order of identifiers", () => {
    const game = gameOf([
      setup("1@A"),
      { ...record("2@A", "1@A", "1@A", "x") },
    ])
    expect(game.entries.map((entry) => entry.parents)).toEqual([[], [ref("1@A")]])
  })
})

describe("claim L9: corrections pick the newest version in force", () => {
  const base = [
    setup("1@A"),
    record("2@A", "1@A", "1@A", "x"),
    correct("3@A", "2@A", "2@A", eventsContent("c1")),
    correct("4@A", "3@A", "2@A", eventsContent("c2")),
  ]

  it("the newest correction wins", () => {
    expect(eventsOf(base)).toEqual(["c2"])
  })

  it("retracting the newest brings back the one before it", () => {
    expect(eventsOf([...base, retract("5@A", "4@A", "4@A")])).toEqual(["c1"])
    expect(eventsOf([...base, undo("5@A", "4@A", "4@A")])).toEqual(["c1"])
  })

  it("retracting the older one changes nothing visible", () => {
    expect(eventsOf([...base, retract("5@A", "4@A", "3@A")])).toEqual(["c2"])
  })
})

describe("claim L1: a correction after an insert still names the entry meant", () => {
  it("section 13.10: correcting 4@A after 5@A was inserted before 3@A", () => {
    const entries = [
      setup("1@A"),
      record("2@A", "1@A", "1@A", "2"),
      record("3@A", "2@A", "2@A", "3"),
      record("4@A", "3@A", "3@A", "4"),
      record("5@A", "4@A", "2@A", "5"),
      correct("6@A", "5@A", "4@A", eventsContent("4 corrected")),
    ]
    expect(eventsOf(entries)).toEqual(["2", "5", "3", "4 corrected"])
  })
})

describe("the helpers of force.ts and order.ts", () => {
  const checked = checkedOf([
    ...ledger,
    record("7@B", "6@B", "2@A", "late"),
    undo("8@A", "7@B", "5@A"),
  ])

  it("inForce follows retractions, and an unknown identifier is not in force", () => {
    expect(inForce(checked, ref("3@B"))).toBe(true)
    expect(inForce(checked, ref("5@A"))).toBe(false)
    expect(inForce(checked, ref("9@Z"))).toBe(false)
  })

  it("versionInForce gives the newest correction in force, or none", () => {
    expect(versionInForce(checked, ref("2@A"))).toEqual(Option.some(ref("4@A")))
    expect(versionInForce(checked, ref("1@A"))).toEqual(Option.some(ref("6@B")))
    expect(versionInForce(checked, ref("3@B"))).toEqual(Option.some(ref("3@B")))
    expect(versionInForce(checked, ref("5@A"))).toEqual(Option.none())
  })

  it("undoCandidate gives a device's newest undoable act in force, or none", () => {
    expect(undoCandidate(checked, DeviceId.make("A"))).toEqual(Option.some(ref("4@A")))
    expect(undoCandidate(checked, DeviceId.make("B"))).toEqual(Option.some(ref("7@B")))
    expect(undoCandidate(checked, DeviceId.make("C"))).toEqual(Option.none())
  })

  it("gameOrder walks the setup first, newest child first", () => {
    expect(gameOrder(checked)).toEqual([ref("1@A"), ref("2@A"), ref("7@B"), ref("3@B")])
  })

  it("entryBefore gives W, or none for the setup and an entry not in the walk", () => {
    expect(entryBefore(checked, ref("2@A"))).toEqual(Option.some(ref("1@A")))
    expect(entryBefore(checked, ref("3@B"))).toEqual(Option.some(ref("7@B")))
    expect(entryBefore(checked, ref("1@A"))).toEqual(Option.none())
    expect(entryBefore(checked, ref("4@A"))).toEqual(Option.none())
    expect(entryBefore(checked, ref("9@Z"))).toEqual(Option.none())
  })
})
