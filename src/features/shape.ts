/**
 * Phase 2, checks 3 to 6 (design section 6.3): one parent per entry, one
 * root that is the setup, no fork, and anchors and targets of the kinds
 * their acts may name. Checks 4 and 5 are in tree.ts.
 */
import { Array as Arr, HashMap, Option, pipe } from "effect"
import {
  EntryKind,
  type EntryId,
} from "../domain/ledger.ts"
import type { KnownEntry } from "./known.ts"
import { keyOf } from "./ledger-index.ts"
import {
  AnchorNotEvent,
  MultipleParents,
  TargetKindMismatch,
  type LedgerRefusal,
} from "./refusals.ts"
import { forks, rootRefusals } from "./tree.ts"

/** Each identifier's key, with its kind when phase 1 knows it. */
type Kinds = HashMap.HashMap<string, Option.Option<EntryKind>>

/** The kinds each act may name as its anchor or target (check 6). */
const namable: Readonly<Record<EntryKind, ReadonlyArray<EntryKind>>> = {
  [EntryKind.enums.Setup]: Arr.empty(),
  [EntryKind.enums.Record]: [EntryKind.enums.Setup, EntryKind.enums.Record],
  [EntryKind.enums.Correct]: [
    EntryKind.enums.Setup,
    EntryKind.enums.Record,
    EntryKind.enums.Correct,
  ],
  [EntryKind.enums.Retract]: [
    EntryKind.enums.Record,
    EntryKind.enums.Correct,
    EntryKind.enums.Retract,
  ],
}

/** The refusals of checks 3 to 6, each check run on its own. */
export const shapeRefusals = (
  nodes: ReadonlyArray<KnownEntry>,
): ReadonlyArray<LedgerRefusal> => {
  const kinds: Kinds = HashMap.fromIterable(Arr.map(nodes, keyedKind))
  return Arr.flatten<ReadonlyArray<ReadonlyArray<LedgerRefusal>>>([
    Arr.getSomes(Arr.map(nodes, multipleParents)),
    rootRefusals(nodes),
    forks(nodes, isKeyIn(kinds)),
    Arr.getSomes(Arr.map(nodes, anchorRefusal(kinds))),
    Arr.getSomes(Arr.map(nodes, targetRefusal(kinds))),
  ])
}

/** An identifier's key with its known kind. */
const keyedKind = (node: KnownEntry) => [keyOf(node.id), node.kind] as const

/** Whether `kinds` holds an identifier under `key`. */
const isKeyIn =
  (kinds: Kinds) =>
  (key: string): boolean =>
    HashMap.has(kinds, key)

/** Check 3: `MultipleParents` for an entry with two or more parents. */
const multipleParents = (node: KnownEntry): Option.Option<LedgerRefusal> =>
  pipe(
    node.parents,
    Option.filter(isMoreThanOne),
    Option.filter(Arr.isReadonlyArrayNonEmpty),
    Option.map(multipleParentsOf(node.id)),
  )

/** Whether a list of parents has more than one member. */
const isMoreThanOne = (parents: ReadonlyArray<EntryId>): boolean =>
  Arr.length(parents) > 1

/** The refusal for `entry` with the given parents. */
const multipleParentsOf =
  (entry: EntryId) => (parents: Arr.NonEmptyReadonlyArray<EntryId>) =>
    new MultipleParents({ entry, parents })

/** Whether `kinds` knows `id`'s kind and `owner`'s act may not name it. */
const isUnnamable = (kinds: Kinds, owner: EntryKind, id: EntryId): boolean =>
  pipe(
    HashMap.get(kinds, keyOf(id)),
    Option.flatten,
    Option.exists(isNotNamableBy(owner)),
  )

/** Whether an act of kind `owner` may not name an entry of the kind given. */
const isNotNamableBy =
  (owner: EntryKind) =>
  (kind: EntryKind): boolean =>
    !Arr.contains(namable[owner], kind)

/** Check 6: `AnchorNotEvent` for an anchor on a correction or retraction. */
const anchorRefusal =
  (kinds: Kinds) =>
  (node: KnownEntry): Option.Option<LedgerRefusal> =>
    pipe(
      node.anchor,
      Option.filter(isUnnamableAnchor(kinds)),
      Option.map(anchorNotEvent(node.id)),
    )

/** Whether a `record` act may not name the anchor given. */
const isUnnamableAnchor =
  (kinds: Kinds) =>
  (anchor: EntryId): boolean =>
    isUnnamable(kinds, EntryKind.enums.Record, anchor)

/** The refusal for `entry` anchored on the anchor given. */
const anchorNotEvent = (entry: EntryId) => (anchor: EntryId) =>
  new AnchorNotEvent({ entry, anchor })

/**
 * Check 6: `TargetKindMismatch` for a correction of a retraction, or a
 * retraction of the setup. Skipped when the entry's own kind is unknown.
 */
const targetRefusal =
  (kinds: Kinds) =>
  (node: KnownEntry): Option.Option<LedgerRefusal> =>
    pipe(
      Option.all([node.kind, node.target]),
      Option.filter(isUnnamableTarget(kinds)),
      Option.map(targetKindMismatch(node.id)),
    )

/** Whether an act of the kind given may not name the target given. */
const isUnnamableTarget =
  (kinds: Kinds) =>
  ([kind, target]: readonly [EntryKind, EntryId]): boolean =>
    isUnnamable(kinds, kind, target)

/** The refusal for `entry` whose act targets the target given. */
const targetKindMismatch =
  (entry: EntryId) =>
  ([, target]: readonly [EntryKind, EntryId]) =>
    new TargetKindMismatch({ entry, target })
