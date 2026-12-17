// Nothing reachable from a checked ledger, from what a read of it
// returns, or from the effective game it yields can change what a later
// read of that ledger returns (review finding mxpj4fk4-mj5dpp:F2). Each
// case reads the ledger, tries to change what it reached, and reads
// again: by assignment to a property, through a writable alias, and by
// changing an array or a record that a read returned. A last case tries
// every change on everything reachable.
import { describe, expect, it } from "@effect/vitest"
import {
  DeviceId,
  EntryKind,
  RetractionCause,
  type Act,
  type EntryId,
} from "../../src/domain/ledger.ts"
import { foldLedger } from "../../src/features/fold.ts"
import {
  inForce,
  undoCandidate,
  versionInForce,
  versionsOf,
} from "../../src/features/force.ts"
import { effectiveGame } from "../../src/features/game.ts"
import {
  childrenOf,
  entriesIn,
  entryOf,
  keyOf,
  keysIn,
  retractorKeysOf,
  setupIn,
  subjectOf,
  undoableOf,
} from "../../src/features/ledger-index.ts"
import { entryBefore, gameOrder } from "../../src/features/order.ts"
import {
  indexOf,
  recordVersionsOf,
  setupVersionsOf,
} from "../../src/features/sealed.ts"
import {
  checkedOf,
  correct,
  eventsContent,
  gameOf,
  record,
  ref,
  retract,
  setup,
  setupContent,
  undo,
  type TestEntry,
} from "../support/ledger.ts"
import { reachableCount, tamperWithAll } from "../support/tamper.ts"

/**
 * A ledger with an insert, corrections of a record and of the setup, a
 * retraction and an undo.
 */
const ledger = (): ReadonlyArray<TestEntry> => [
  setup("1@A", "lineup"),
  record("2@A", "1@A", "1@A", "a ball", "passed ball"),
  record("3@B", "2@A", "2@A", "strike"),
  correct("4@A", "3@B", "2@A", eventsContent("a ball", "wild pitch", "a foul")),
  retract("5@A", "4@A", "3@B"),
  correct("6@B", "5@A", "1@A", setupContent("new lineup")),
  record("7@A", "6@B", "1@A", "a foul"),
  undo("8@A", "7@A", "7@A"),
]

const ids = ["1@A", "2@A", "3@B", "4@A", "5@A", "6@B", "7@A", "8@A"].map(ref)
const keys = ids.map(keyOf)
const devices = [DeviceId.make("A"), DeviceId.make("B")]

/** A checked ledger and the entries it was checked from. */
const subject = () => {
  const entries = ledger()
  return { entries, checked: checkedOf(entries) }
}

type Subject = ReturnType<typeof subject>

/** What every read of the ledger returns, with the index's own reads. */
const readValues = ({ entries, checked }: Subject) => {
  const index = indexOf(checked)
  return {
    order: gameOrder(checked),
    before: ids.map((id) => entryBefore(checked, id)),
    inForce: ids.map((id) => inForce(checked, id)),
    undo: devices.map((device) => undoCandidate(checked, device)),
    version: ids.map((id) => versionInForce(checked, id)),
    versions: ids.map((id) => versionsOf(checked, id)),
    setupVersions: setupVersionsOf(checked),
    recordVersions: keys.map((key) => recordVersionsOf(checked, key)),
    entries: entriesIn(index),
    keys: keysIn(index),
    setup: setupIn(index),
    entry: keys.map((key) => entryOf(index, key)),
    retractors: keys.map((key) => retractorKeysOf(index, key)),
    children: keys.map((key) => childrenOf(index, key)),
    undoable: devices.map((device) => undoableOf(index, device)),
    subjects: keys.map((key) => subjectOf(index, key)),
    game: effectiveGame(checked),
    fold: foldLedger(entries),
  }
}

/** Every read, as text, so that the record cannot change after it. */
const readsOf = (ledgerUnderTest: Subject): string =>
  JSON.stringify(readValues(ledgerUnderTest))

/** A writable view of an identifier's counter. */
interface WritableCounter {
  counter: number
}

/** A writable view of an array's length and elements. */
interface WritableArray {
  length: number
  [place: number]: unknown
}

describe("a checked ledger and what its reads return", () => {
  it("read the same after assignment to a property", () => {
    const under = subject()
    const before = readsOf(under)
    const game = gameOf(under.entries)
    Object.assign(under.checked, { index: indexOf(checkedOf([setup("1@B")])) })
    Object.assign(indexOf(under.checked), { entries: [] })
    Object.assign(game, { entries: [], events: [] })
    gameOrder(under.checked).forEach((id) => {
      Object.assign(id, { counter: 99 })
    })
    expect(readsOf(under)).toEqual(before)
  })

  it("read the same after a change through a writable alias", () => {
    const under = subject()
    const before = readsOf(under)
    const game: { head: EntryId; entries: unknown } = effectiveGame(
      under.checked,
    )
    game.head = ref("99@A")
    game.entries = []
    const head: WritableCounter = effectiveGame(under.checked).head
    head.counter = 99
    const setupId: WritableCounter = setupIn(indexOf(under.checked)).id
    setupId.counter = 99
    const setupEntry: { parents: unknown } = entriesIn(indexOf(under.checked))[0]
    setupEntry.parents = [ref("2@A")]
    expect(readsOf(under)).toEqual(before)
  })

  it("read the same after a returned array or record is changed", () => {
    const under = subject()
    const before = readsOf(under)
    const index = indexOf(under.checked)
    const changed: ReadonlyArray<WritableArray> = [
      gameOrder(under.checked),
      childrenOf(index, keyOf(ref("1@A"))),
      undoableOf(index, DeviceId.make("A")),
      setupVersionsOf(under.checked),
      entriesIn(index),
      effectiveGame(under.checked).events,
      effectiveGame(under.checked).entries,
    ]
    changed.forEach((array) => {
      array[0] = undefined
      array.length = 0
    })
    const version: { content: unknown } = setupIn(index)
    version.content = "forged lineup"
    expect(readsOf(under)).toEqual(before)
  })

  it("read the same after the caller changes its own entries", () => {
    // Backlog "Overruled in T02" (mxpvc4c9-z4wdfu:F1; coordinator ruling
    // F9): the caller's parents, acts and event lists change after
    // checkLedger, and the checked ledger's reads stay as they were.
    const parentsOfSecond: Array<EntryId> = [ref("1@A")]
    const eventsOfSecond: [string, ...Array<string>] = ["a ball", "passed ball"]
    const actOfSecond: {
      _tag: typeof EntryKind.enums.Record
      anchor: EntryId
      events: [string, ...Array<string>]
    } = {
      _tag: EntryKind.enums.Record,
      anchor: ref("1@A"),
      events: eventsOfSecond,
    }
    const second = {
      id: ref("2@A"),
      parents: parentsOfSecond,
      act: actOfSecond,
    }
    const third: {
      id: EntryId
      parents: Array<EntryId>
      act: Act<string, string>
    } = {
      id: ref("3@A"),
      parents: [ref("2@A")],
      act: {
        _tag: EntryKind.enums.Record,
        anchor: ref("2@A"),
        events: ["strike"],
      },
    }
    const checked = checkedOf([setup("1@A"), second, third])
    const readsOfChecked = () =>
      JSON.stringify({
        order: gameOrder(checked),
        inForce: ids.map((id) => inForce(checked, id)),
        versions: ids.map((id) => versionsOf(checked, id)),
        game: effectiveGame(checked),
      })
    const before = readsOfChecked()
    parentsOfSecond[0] = ref("3@A")
    parentsOfSecond.push(ref("1@B"))
    eventsOfSecond.splice(0, 2, "forged")
    actOfSecond.anchor = ref("3@A")
    second.parents = []
    third.parents.length = 0
    third.act = {
      _tag: EntryKind.enums.Retract,
      target: ref("2@A"),
      cause: RetractionCause.enums.Scorer,
    }
    expect(readsOfChecked()).toEqual(before)
    expect(effectiveGame(checked).events).toHaveLength(3)
  })

  it("read the same after every change is tried on all they reach", () => {
    const under = subject()
    const before = readsOf(under)
    const roots = [
      under.checked,
      indexOf(under.checked),
      readValues(under),
      gameOf(under.entries),
    ]
    expect(reachableCount(roots)).toBeGreaterThan(100)
    tamperWithAll(roots)
    expect(readsOf(under)).toEqual(before)
  })
})
