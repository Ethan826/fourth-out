// A second, plain implementation of phase 4 for small valid ledgers,
// written straight from the definitions of design sections 6.5 to 6.8 with
// ordinary recursion and no index. The property test compares the fold's
// effective events with these.
import { Match, Option } from "effect"
import {
  EntryIdOrder,
  EntryKind,
  type EntryId,
} from "../../src/domain/ledger.ts"
import { anchorOf, targetOf } from "../../src/features/fields.ts"
import { isKind } from "../support/script.ts"
import { show, type TestEntry } from "../support/ledger.ts"

/** Whether two identifiers are equal. */
const same = (a: EntryId, b: EntryId): boolean => show(a) === show(b)

/** The entry with identifier `id`. */
const find = (entries: ReadonlyArray<TestEntry>, id: EntryId) =>
  entries.find((entry) => same(entry.id, id))

/**
 * 6.5: an entry is in force when no in-force retract entry targets it.
 */
const inForce = (entries: ReadonlyArray<TestEntry>, id: EntryId): boolean =>
  entries
    .filter(
      (entry) =>
        isKind(entry, EntryKind.enums.Retract) &&
        Option.exists(targetOf(entry.act), (target) => same(target, id)),
    )
    .every((retraction) => !inForce(entries, retraction.id))

/** 6.6: the subject of a correction, following targets to a setup or record. */
const subjectOf = (entries: ReadonlyArray<TestEntry>, entry: TestEntry): EntryId => {
  const target = Option.getOrUndefined(targetOf(entry.act))
  const aimed = target === undefined ? undefined : find(entries, target)
  return aimed !== undefined && isKind(aimed, EntryKind.enums.Correct)
    ? subjectOf(entries, aimed)
    : (target ?? entry.id)
}

/**
 * 6.6: the events of the version in force of record `id`: those of its
 * in-force correction with the highest identifier, or its own.
 */
const versionEvents = (
  entries: ReadonlyArray<TestEntry>,
  record: TestEntry,
): { readonly version: EntryId; readonly events: ReadonlyArray<string> } => {
  const corrections = entries
    .filter(
      (entry) =>
        isKind(entry, EntryKind.enums.Correct) &&
        inForce(entries, entry.id) &&
        same(subjectOf(entries, entry), record.id),
    )
    .sort((a, b) => EntryIdOrder(a.id, b.id))
  const newest = corrections[corrections.length - 1]
  const chosen = newest ?? record
  return { version: chosen.id, events: eventsHeld(chosen) }
}

/** The events an entry's act holds, its own or its replacement's. */
const eventsHeld = (entry: TestEntry): ReadonlyArray<string> =>
  Match.valueTags(entry.act, {
    [EntryKind.enums.Setup]: () => [],
    [EntryKind.enums.Record]: (act) => act.events,
    [EntryKind.enums.Retract]: () => [],
    [EntryKind.enums.Correct]: (act) =>
      Match.valueTags(act.replacement, {
        [EntryKind.enums.Setup]: () => [],
        [EntryKind.enums.Record]: (content) => content.events,
      }),
  })

/** 6.7: the children of `id` in game order, highest identifier first. */
const children = (entries: ReadonlyArray<TestEntry>, id: EntryId) =>
  entries
    .filter((entry) => Option.exists(anchorOf(entry.act), (anchor) => same(anchor, id)))
    .sort((a, b) => EntryIdOrder(b.id, a.id))

/** 6.7: the depth-first pre-order walk from `id`. */
const walk = (entries: ReadonlyArray<TestEntry>, id: EntryId): Array<EntryId> => [
  id,
  ...children(entries, id).flatMap((child) => walk(entries, child.id)),
]

/**
 * 6.8: the walk, each in-force record replaced by its version's events,
 * each written "entry#item (version): event".
 */
export const oracleEvents = (entries: ReadonlyArray<TestEntry>): Array<string> => {
  const root = entries.find((entry) => isKind(entry, EntryKind.enums.Setup))
  if (root === undefined) return []
  return walk(entries, root.id).flatMap((id) => {
    const entry = find(entries, id)
    if (entry === undefined || !isKind(entry, EntryKind.enums.Record)) return []
    if (!inForce(entries, id)) return []
    const { version, events } = versionEvents(entries, entry)
    return events.map(
      (event, item) => `${show(id)}#${String(item)} (${show(version)}): ${event}`,
    )
  })
}
