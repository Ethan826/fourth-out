// Deep ledgers (coordinator ruling 6 and F8): a chain of 10,000 records,
// 10,000 nested retractions and a chain of 10,000 corrections each fold,
// without exhausting the stack, to an exact expected result.
import { describe, expect, it } from "@effect/vitest"
import {
  correct,
  eventsContent,
  gameOf,
  record,
  ref,
  retract,
  setup,
  type TestEntry,
} from "../support/ledger.ts"

/** How long one deep fold may take, in milliseconds. */
const deepTimeout = 120_000

/** How many entries each deep chain adds after its first record. */
const depth = 10_000

/** `count` entries built by `entryAt` from counter `first` on. */
const chain = (
  first: number,
  count: number,
  entryAt: (counter: number) => TestEntry,
): Array<TestEntry> =>
  Array.from({ length: count }, (_, index) => entryAt(first + index))

/** The identifier with `counter` on device A. */
const onA = (counter: number): string => `${String(counter)}@A`

describe("deep ledgers", () => {
  it(
    "a chain of 10,000 records",
    () => {
      const entries = [
        setup("1@A"),
        ...chain(2, depth, (counter) =>
          record(onA(counter), onA(counter - 1), onA(counter - 1), String(counter)),
        ),
      ]
      const game = gameOf(entries)
      expect(game.events.map((each) => each.event)).toEqual(
        Array.from({ length: depth }, (_, index) => String(index + 2)),
      )
      expect(game.head).toEqual(ref(onA(depth + 1)))
    },
    deepTimeout,
  )

  it(
    "10,000 nested retractions",
    () => {
      const entries = [
        setup("1@A"),
        record("2@A", "1@A", "1@A", "a ball"),
        ...chain(3, depth, (counter) =>
          retract(onA(counter), onA(counter - 1), onA(counter - 1)),
        ),
      ]
      const game = gameOf(entries)
      // The newest retraction is in force; each one below it flips, and
      // an even number of them stands above the first, which is out.
      expect(game.events.map((each) => each.event)).toEqual(["a ball"])
      expect(game.head).toEqual(ref(onA(depth + 2)))
      const odd = gameOf(entries.slice(0, -1))
      expect(odd.events).toEqual([])
    },
    deepTimeout,
  )

  it(
    "a chain of 10,000 corrections",
    () => {
      const entries = [
        setup("1@A"),
        record("2@A", "1@A", "1@A", "a ball"),
        ...chain(3, depth, (counter) =>
          correct(
            onA(counter),
            onA(counter - 1),
            onA(counter - 1),
            eventsContent(`version ${String(counter)}`),
          ),
        ),
      ]
      const game = gameOf(entries)
      expect(game.events.map((each) => each.event)).toEqual([
        `version ${String(depth + 2)}`,
      ])
      expect(game.events[0]?.ref).toEqual({
        entry: ref("2@A"),
        version: ref(onA(depth + 2)),
        item: 0,
      })
      expect(game.events[0]?.versions.length).toBe(depth + 1)
    },
    deepTimeout,
  )
})
