// A writer that builds valid ledgers by appending the scorer's acts after
// the head, the way the decide functions of a later tranche will: the
// anchor of an insert-before comes from `entryBefore`, and the target of
// an undo from `undoCandidate` (design sections 5.4, 6.5 and 6.7).
import { assert } from "@effect/vitest"
import { Array as Arr, Option } from "effect"
import { DeviceId, type Content, type EntryId } from "../../src/domain/ledger.ts"
import { undoCandidate } from "../../src/features/force.ts"
import { entryBefore } from "../../src/features/order.ts"
import {
  checkedOf,
  correct,
  gameOf,
  record,
  ref,
  retract,
  setup,
  show,
  undo,
  type TestEntry,
} from "./ledger.ts"

/** A valid ledger under construction, written act by act. */
export interface Writer {
  readonly entries: ReadonlyArray<TestEntry>
}

/** A ledger holding only the setup `1@device`. */
export const begin = (device = "A", content = "lineup"): Writer => ({
  entries: [setup(`1@${device}`, content)],
})

/** The head of write order, which the next entry names as parent. */
export const headOf = (writer: Writer): EntryId => gameOf(writer.entries).head

/**
 * Appends an act by `device` after the head, with one more than the
 * head's counter (design section 5.1).
 */
export const write = (
  writer: Writer,
  device: string,
  act: (at: string, parent: string) => TestEntry,
): Writer => {
  const head = headOf(writer)
  const at = `${String(head.counter + 1)}@${device}`
  return { entries: [...writer.entries, act(at, show(head))] }
}

/** Records events at the end of the game (design section 5.4). */
export const recordAtEnd = (
  writer: Writer,
  device: string,
  first: string,
  ...rest: ReadonlyArray<string>
): Writer => {
  const game = gameOf(writer.entries)
  const anchor = Arr.last(game.events).pipe(
    Option.map((last) => last.ref.entry),
    Option.getOrElse(() => game.setup.entry),
  )
  return write(writer, device, (at, parent) =>
    record(at, parent, show(anchor), first, ...rest),
  )
}

/** Inserts an event before `x`, anchored on W (design section 6.7). */
export const insertBefore = (
  writer: Writer,
  device: string,
  x: string,
  event: string,
): Writer =>
  Option.match(entryBefore(checkedOf(writer.entries), ref(x)), {
    onNone: () => assert.fail(`no entry before ${x}`),
    onSome: (w) =>
      write(writer, device, (at, parent) => record(at, parent, show(w), event)),
  })

/** Inserts an event after `y`, anchored on `y`. */
export const insertAfter = (
  writer: Writer,
  device: string,
  y: string,
  event: string,
): Writer =>
  write(writer, device, (at, parent) => record(at, parent, y, event))

/** Corrects `target` with `replacement`. */
export const correctAct = (
  writer: Writer,
  device: string,
  target: string,
  replacement: Content<string, string>,
): Writer =>
  write(writer, device, (at, parent) =>
    correct(at, parent, target, replacement),
  )

/** Retracts `target`, cause scorer. */
export const retractAct = (
  writer: Writer,
  device: string,
  target: string,
): Writer => write(writer, device, (at, parent) => retract(at, parent, target))

/** Undoes `device`'s newest undoable act in force, if it has one. */
export const undoAct = (
  writer: Writer,
  device: string,
): Option.Option<Writer> =>
  Option.map(
    undoCandidate(checkedOf(writer.entries), DeviceId.make(device)),
    (target) =>
      write(writer, device, (at, parent) => undo(at, parent, show(target))),
  )
