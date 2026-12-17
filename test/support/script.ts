// A generator of valid ledgers for the property tests. A script is a list
// of whole numbers; each picks one act of the scorer on device A or B
// (record at the end, insert before, insert after, correct, retract, undo)
// and its target, and the writer of ./writer.ts writes it as the decide
// functions would. The same script always gives the same ledger, and a
// shrunk script gives a shorter one.
import { Arbitrary, Option, Predicate, Schema } from "effect"
import { EntryKind, type EntryId } from "../../src/domain/ledger.ts"
import { targetOf } from "../../src/features/fields.ts"
import { inForce } from "../../src/features/force.ts"
import { gameOrder } from "../../src/features/order.ts"
import {
  checkedOf,
  eventsContent,
  setupContent,
  show,
  type TestEntry,
} from "./ledger.ts"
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
} from "./writer.ts"

/** Runs per property: enough to reach every act on both devices. */
export const propertyRuns = { arbitrary: { runs: 150 } }

/** The largest number a script holds. */
const scriptMaximum = 1_000_000

/** The most acts a script writes. */
const scriptLength = 14

/** One number of a script. */
export const Step = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(scriptMaximum),
)

/** Scripts of up to {@link scriptLength} acts. */
export const scripts = Arbitrary.array(Arbitrary.schema(Step), {
  maxLength: scriptLength,
})

/** Shuffle seeds and other free numbers. */
export const numbers = Arbitrary.schema(Step)

/** An insert before X, as the writer wrote it (claim L10). */
export interface Insert {
  readonly entry: EntryId
  readonly before: EntryId
  readonly writtenAt: number
}

/** A ledger written from a script, with every insert-before it made. */
export interface Scripted {
  readonly writer: Writer
  readonly inserts: ReadonlyArray<Insert>
}

/** The device a step writes on. */
export const deviceOf = (step: number): string =>
  Math.floor(step / 8) % 2 === 0 ? "A" : "B"

/** One of `items`, picked by `step`. */
export const pick = <A>(items: ReadonlyArray<A>, step: number): Option.Option<A> =>
  items.length === 0
    ? Option.none()
    : Option.fromNullishOr(items[Math.floor(step / 16) % items.length])

/** Whether an entry's act has the kind `kind`. */
export const isKind = (entry: TestEntry, kind: string): boolean =>
  Predicate.isTagged(entry.act, kind)

/** Writes the ledger a script describes. */
export const scripted = (script: ReadonlyArray<number>): Scripted =>
  script.reduce<Scripted>(
    (state, step, index) => writeStep(state, step, index),
    { writer: begin(), inserts: [] },
  )

/** Writes one act of a script. */
const writeStep = (state: Scripted, step: number, index: number): Scripted => {
  const { writer } = state
  const device = deviceOf(step)
  const event = `e${String(index)}`
  const atEnd = (): Scripted => ({
    writer: recordAtEnd(writer, device, event),
    inserts: state.inserts,
  })
  const checked = checkedOf(writer.entries)
  const entries = writer.entries
  const inForceNow = (entry: TestEntry) => inForce(checked, entry.id)
  const records = entries.filter((entry) =>
    isKind(entry, EntryKind.enums.Record),
  )
  switch (step % 7) {
    case 2:
      return Option.match(pick(gameOrder(checked).slice(1), step), {
        onNone: atEnd,
        onSome: (before) => {
          const next = insertBefore(writer, device, show(before), event)
          return {
            writer: next,
            inserts: [
              ...state.inserts,
              { entry: headOf(next), before, writtenAt: next.entries.length },
            ],
          }
        },
      })
    case 3:
      return Option.match(pick(records, step), {
        onNone: atEnd,
        onSome: (after) => ({
          writer: insertAfter(writer, device, show(after.id), event),
          inserts: state.inserts,
        }),
      })
    case 4:
      return Option.match(
        pick(
          entries.filter(
            (entry) =>
              !isKind(entry, EntryKind.enums.Retract) && inForceNow(entry),
          ),
          step,
        ),
        {
          onNone: atEnd,
          onSome: (target) => ({
            writer: correctAct(
              writer,
              device,
              show(target.id),
              isSetupSubject(entries, target)
                ? setupContent(`lineup ${String(index)}`)
                : eventsContent(event, `${event}+`),
            ),
            inserts: state.inserts,
          }),
        },
      )
    case 5:
      return Option.match(
        pick(
          entries.filter(
            (entry) =>
              !isKind(entry, EntryKind.enums.Setup) && inForceNow(entry),
          ),
          step,
        ),
        {
          onNone: atEnd,
          onSome: (target) => ({
            writer: retractAct(writer, device, show(target.id)),
            inserts: state.inserts,
          }),
        },
      )
    case 6:
      return Option.match(undoAct(writer, device), {
        onNone: atEnd,
        onSome: (next) => ({ writer: next, inserts: state.inserts }),
      })
    default:
      return atEnd()
  }
}

/** Whether a correction of `target` corrects the setup (design 6.6). */
export const isSetupSubject = (
  entries: ReadonlyArray<TestEntry>,
  target: TestEntry,
): boolean => {
  if (isKind(target, EntryKind.enums.Setup)) return true
  if (!isKind(target, EntryKind.enums.Correct)) return false
  const aimedAt = Option.getOrUndefined(targetOf(target.act))
  const next = entries.find(
    (entry) => aimedAt !== undefined && show(entry.id) === show(aimedAt),
  )
  return next !== undefined && isSetupSubject(entries, next)
}
