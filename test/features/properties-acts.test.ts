// Properties of the effective game over ledgers written by the scripted
// writer (design section 14, claims L8 and L10), and the oracle: a plain
// second implementation of sections 6.5 to 6.8 gives the same events.
import { assert, describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { EntryKind, type EntryId } from "../../src/domain/ledger.ts"
import { anchorOf } from "../../src/features/fields.ts"
import { inForce } from "../../src/features/force.ts"
import { gameOrder } from "../../src/features/order.ts"
import {
  checkedOf,
  eventsContent,
  gameOf,
  ref,
  setupContent,
  show,
  type TestEntry,
} from "../support/ledger.ts"
import {
  deviceOf,
  isKind,
  isSetupSubject,
  numbers,
  pick,
  propertyRuns,
  scripted,
  scripts,
  type Insert,
} from "../support/script.ts"
import {
  begin,
  correctAct,
  headOf,
  insertAfter,
  insertBefore,
  recordAtEnd,
  retractAct,
  undoAct,
  type Writer,
} from "../support/writer.ts"
import { oracleEvents } from "./oracle.ts"

/** One undoable act on `device`, picked by `step` (claim L8). */
const undoableAct = (writer: Writer, device: string, step: number): Writer => {
  const checked = checkedOf(writer.entries)
  const walk = gameOrder(checked).slice(1)
  const live = writer.entries.filter((entry) => inForce(checked, entry.id))
  const atEnd = () => recordAtEnd(writer, device, "act")
  switch (step % 5) {
    case 1:
      return Option.match(pick(walk, step), {
        onNone: atEnd,
        onSome: (x) => insertBefore(writer, device, show(x), "act"),
      })
    case 2:
      return Option.match(pick(walk, step), {
        onNone: atEnd,
        onSome: (y) => insertAfter(writer, device, show(y), "act"),
      })
    case 3:
      return Option.match(
        pick(
          live.filter((entry) => !isKind(entry, EntryKind.enums.Retract)),
          step,
        ),
        {
          onNone: atEnd,
          onSome: (entry) =>
            correctAct(
              writer,
              device,
              show(entry.id),
              isSetupSubject(writer.entries, entry)
                ? setupContent("act lineup")
                : eventsContent("act"),
            ),
        },
      )
    case 4:
      return Option.match(
        pick(
          live.filter((entry) => !isKind(entry, EntryKind.enums.Setup)),
          step,
        ),
        {
          onNone: atEnd,
          onSome: (entry) => retractAct(writer, device, show(entry.id)),
        },
      )
    default:
      return atEnd()
  }
}

/** What an act and its undo must leave as it was. */
const visible = (entries: ReadonlyArray<TestEntry>) => {
  const game = gameOf(entries)
  return {
    setup: game.setup.setup,
    version: game.setup.version,
    events: game.events.map((each) => ({ ref: each.ref, event: each.event })),
  }
}

describe("claim L8: an act and then its undo give back the game before it", () => {
  it.prop(
    "for every undoable act, the setup's corrections included",
    [scripts, numbers],
    ([script, step]) => {
      const { writer } = scripted(script)
      const device = deviceOf(step)
      const acted = undoableAct(writer, device, step)
      const act = headOf(acted)
      Option.match(undoAct(acted, device), {
        onNone: () => assert.fail("the act just written is undoable"),
        onSome: (undone) => {
          const last = undone.entries[undone.entries.length - 1]
          expect(last?.act).toMatchObject({ target: act })
          expect(visible(undone.entries)).toEqual(visible(writer.entries))
        },
      })
    },
    propertyRuns,
  )
})

/** Whether `entry` descends from `ancestor` in the game-order tree. */
const descendsFrom = (
  entries: ReadonlyArray<TestEntry>,
  entry: EntryId,
  ancestor: EntryId,
): boolean => {
  const found = entries.find((each) => show(each.id) === show(entry))
  const anchor =
    found === undefined ? undefined : Option.getOrUndefined(anchorOf(found.act))
  if (anchor === undefined) return false
  return show(anchor) === show(ancestor) || descendsFrom(entries, anchor, ancestor)
}

/**
 * Checks P6 of the design on a ledger and its inserts-before: (a) just
 * after N is written, N immediately precedes X in the walk with retracted
 * entries included; (b) after every later entry, N still precedes X and
 * every entry between them descends from N. Gives how many entries it
 * found between an N and its X.
 */
const expectInsertsHold = (
  entries: ReadonlyArray<TestEntry>,
  inserts: ReadonlyArray<Insert>,
): number => {
  let between = 0
  for (const insert of inserts) {
    for (let length = insert.writtenAt; length <= entries.length; length += 1) {
      const prefix = entries.slice(0, length)
      const walk = gameOrder(checkedOf(prefix)).map(show)
      const at = walk.indexOf(show(insert.entry))
      const before = walk.indexOf(show(insert.before))
      expect(at).toBeGreaterThanOrEqual(0)
      expect(before).toBeGreaterThan(at)
      if (length === insert.writtenAt) expect(before).toBe(at + 1)
      for (const middle of walk.slice(at + 1, before)) {
        between += 1
        expect(descendsFrom(prefix, ref(middle), insert.entry)).toBe(true)
      }
    }
  }
  return between
}

describe("claim L10: an insert before X lands, and stays, before X", () => {
  it.prop(
    "P6 (a) and (b) over written ledgers",
    [scripts],
    ([script]) => {
      const { writer, inserts } = scripted(script)
      expectInsertsHold(writer.entries, inserts)
    },
    propertyRuns,
  )

  it("reaches a later descendant between the insert and X", () => {
    const three = recordAtEnd(recordAtEnd(begin(), "A", "2"), "A", "3")
    const four = insertAfter(three, "A", "2@A", "4")
    const five = insertBefore(four, "A", "3@A", "5")
    const six = insertAfter(five, "A", "5@A", "6")
    expect(gameOf(six.entries).events.map((each) => each.event)).toEqual([
      "2",
      "4",
      "5",
      "6",
      "3",
    ])
    const insert = {
      entry: ref("5@A"),
      before: ref("3@A"),
      writtenAt: five.entries.length,
    }
    expect(expectInsertsHold(six.entries, [insert])).toBe(1)
  })
})

describe("the oracle", () => {
  it.prop(
    "a plain implementation of sections 6.5 to 6.8 gives the same events",
    [scripts],
    ([script]) => {
      const { entries } = scripted(script).writer
      const folded = gameOf(entries).events.map(
        (each) =>
          `${show(each.ref.entry)}#${String(each.ref.item)} (${show(each.ref.version)}): ${each.event}`,
      )
      expect(folded).toEqual(oracleEvents(entries))
    },
    propertyRuns,
  )
})
