// Test-side builders for ledgers of short strings: identifiers written as
// "7@A", entries built field by field, and the fold's result read back as
// a game, a checked ledger, a list of events or a diagnostic.
import { assert } from "@effect/vitest"
import { Result } from "effect"
import type { EffectiveGame } from "../../src/domain/effective.ts"
import { GameId } from "../../src/domain/game.ts"
import {
  Counter,
  DeviceId,
  EntryId,
  EntryKind,
  RetractionCause,
  type Content,
  type Entry,
} from "../../src/domain/ledger.ts"
import {
  checkLedger,
  foldLedger,
  type CheckedLedger,
  type LedgerRefusal,
} from "../../src/features/fold.ts"

/** An entry whose setup and events are strings. */
export type TestEntry = Entry<string, string>

/** The fixed game identifier for fixtures of one ledger (section 5.2). */
export const fixtureGame = GameId.make("fixture-game")

/** The identifier written `counter@device`, such as "7@A". */
export const ref = (text: string): EntryId => {
  const [counter, device] = text.split("@")
  return EntryId.make({
    device: DeviceId.make(device ?? ""),
    counter: Counter.make(Number(counter)),
  })
}

/** An identifier written back as "7@A". */
export const show = (id: EntryId): string =>
  `${String(id.counter)}@${id.device}`

/** A setup offered as content or replacement. */
export const setupContent = (setup: string): Content<string, string> => ({
  _tag: EntryKind.enums.Setup,
  setup,
})

/** Events offered as content or replacement. */
export const eventsContent = (
  first: string,
  ...rest: ReadonlyArray<string>
): Content<string, string> => ({
  _tag: EntryKind.enums.Record,
  events: [first, ...rest],
})

/** One parent, or a list of them. */
type Parents = string | ReadonlyArray<string>

/** The identifiers of `parents`. */
const parentList = (parents: Parents) =>
  typeof parents === "string" ? [ref(parents)] : parents.map(ref)

/** A setup entry; its parents default to none. */
export const setup = (
  at: string,
  content = "lineup",
  parents: ReadonlyArray<string> = [],
): TestEntry => ({
  id: ref(at),
  parents: parents.map(ref),
  act: { _tag: EntryKind.enums.Setup, game: fixtureGame, setup: content },
})

/** A record entry. */
export const record = (
  at: string,
  parents: Parents,
  anchor: string,
  ...events: readonly [string, ...Array<string>]
): TestEntry => ({
  id: ref(at),
  parents: parentList(parents),
  act: { _tag: EntryKind.enums.Record, anchor: ref(anchor), events },
})

/** A correct entry. */
export const correct = (
  at: string,
  parents: Parents,
  target: string,
  replacement: Content<string, string>,
): TestEntry => ({
  id: ref(at),
  parents: parentList(parents),
  act: { _tag: EntryKind.enums.Correct, target: ref(target), replacement },
})

/** A retract entry, cause scorer unless given. */
export const retract = (
  at: string,
  parents: Parents,
  target: string,
  cause: RetractionCause = RetractionCause.enums.Scorer,
): TestEntry => ({
  id: ref(at),
  parents: parentList(parents),
  act: { _tag: EntryKind.enums.Retract, target: ref(target), cause },
})

/** An undo: a retract entry with cause undo. */
export const undo = (at: string, parents: Parents, target: string) =>
  retract(at, parents, target, RetractionCause.enums.Undo)

/** The refusals of a fold, or none when it succeeds. */
export const refusalsOf = (
  entries: Iterable<TestEntry>,
): ReadonlyArray<LedgerRefusal> =>
  Result.match(foldLedger(entries), {
    onSuccess: () => [],
    onFailure: (refusals) => refusals,
  })

/** The effective game of a ledger that must fold. */
export const gameOf = (
  entries: Iterable<TestEntry>,
): EffectiveGame<string, string> =>
  Result.match(foldLedger(entries), {
    onSuccess: (game) => game,
    onFailure: (refusals) =>
      assert.fail(`refused: ${JSON.stringify(refusals)}`),
  })

/** The checked ledger of a ledger that must pass phases 1 to 3. */
export const checkedOf = (
  entries: Iterable<TestEntry>,
): CheckedLedger<string, string> =>
  Result.match(checkLedger(entries), {
    onSuccess: (checked) => checked,
    onFailure: (refusals) =>
      assert.fail(`refused: ${JSON.stringify(refusals)}`),
  })

/** The effective events, as strings. */
export const eventsOf = (
  entries: Iterable<TestEntry>,
): ReadonlyArray<string> => gameOf(entries).events.map((each) => each.event)

/** The effective events' references, written as "8@A#1". */
export const refsOf = (entries: Iterable<TestEntry>): ReadonlyArray<string> =>
  gameOf(entries).events.map(
    (each) => `${show(each.ref.entry)}#${String(each.ref.item)}`,
  )
