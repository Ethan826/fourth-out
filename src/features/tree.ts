/**
 * Phase 2, checks 4 and 5 (design section 6.3): the parent links form one
 * tree rooted at the setup, with no fork, so write order is one chain.
 */
import { Array as Arr, Option, Record as Rec, pipe } from "effect"
import { EntryIdOrder, EntryKind, type EntryId } from "../domain/ledger.ts"
import type { KnownEntry } from "./known.ts"
import { keyOf } from "./ledger-index.ts"
import {
  Fork,
  MissingParent,
  MultipleRoots,
  SetupMissing,
  SetupNotRoot,
  type LedgerRefusal,
} from "./refusals.ts"

/** One known parent link from a child to a parent in the ledger. */
interface ParentLink {
  readonly parent: EntryId
  readonly child: EntryId
}

/**
 * Check 4. `SetupMissing` when no identifier is a setup and none is of
 * unknown kind (coordinator ruling F3); `MultipleRoots` listing every
 * setup with no parents; `SetupNotRoot` for each setup with a parent;
 * `MissingParent` for each other entry with no parent.
 */
export const rootRefusals = (
  nodes: ReadonlyArray<KnownEntry>,
): ReadonlyArray<LedgerRefusal> => {
  const setups = Arr.filter(nodes, isSetup)
  const unknown = Arr.filter(nodes, isOfUnknownKind)
  const roots = Arr.map(Arr.filter(setups, hasNoParents), nodeId)
  const nonSetup = Arr.filter(nodes, isKnownNonSetup)
  return Arr.flatten<ReadonlyArray<ReadonlyArray<LedgerRefusal>>>([
    Arr.isReadonlyArrayEmpty(setups) && Arr.isReadonlyArrayEmpty(unknown)
      ? [new SetupMissing()]
      : Arr.empty(),
    Arr.isReadonlyArrayNonEmpty(roots) && Arr.length(roots) > 1
      ? [new MultipleRoots({ roots: Arr.sort(roots, EntryIdOrder) })]
      : Arr.empty(),
    Arr.map(Arr.filter(setups, hasParents), setupNotRoot),
    Arr.map(Arr.filter(nonSetup, hasNoParents), missingParent),
  ])
}

/**
 * Check 5: a `Fork` for each entry in the ledger that is a parent of two
 * or more entries, with the children in the order of identifiers. Two
 * entries that share a counter and differ in device are a fork, never a
 * conflict, since their identifiers differ. `present` holds the key of
 * every identifier in the ledger.
 */
export const forks = (
  nodes: ReadonlyArray<KnownEntry>,
  present: (key: string) => boolean,
): ReadonlyArray<LedgerRefusal> =>
  pipe(
    Arr.flatMap(nodes, parentLinks),
    Arr.filter(hasParentIn(present)),
    Arr.groupBy(parentKey),
    Rec.values,
    Arr.filter(isShared),
    Arr.map(forkOf),
  )

/** Whether the identifier is known to be a setup. */
const isSetup = (node: KnownEntry): boolean =>
  Option.contains(node.kind, EntryKind.enums.Setup)

/** Whether the identifier's kind is unknown, its variants disagreeing. */
const isOfUnknownKind = (node: KnownEntry): boolean => Option.isNone(node.kind)

/** Whether the identifier is known to be of a kind other than a setup. */
const isKnownNonSetup = (node: KnownEntry): boolean =>
  Option.isSome(node.kind) && !isSetup(node)

/** Whether the identifier is known to have no parents. */
const hasNoParents = (node: KnownEntry): boolean =>
  Option.exists(node.parents, Arr.isReadonlyArrayEmpty)

/** Whether the identifier is known to have at least one parent. */
const hasParents = (node: KnownEntry): boolean =>
  Option.exists(node.parents, Arr.isReadonlyArrayNonEmpty)

/** An identifier. */
const nodeId = (node: KnownEntry): EntryId => node.id

/** The refusal for a setup with a parent. */
const setupNotRoot = (node: KnownEntry) =>
  new SetupNotRoot({ entry: node.id })

/** The refusal for an entry other than a setup with no parent. */
const missingParent = (node: KnownEntry) =>
  new MissingParent({ entry: node.id })

/** The known parent links of an identifier. */
const parentLinks = (node: KnownEntry): ReadonlyArray<ParentLink> =>
  Arr.map(Option.getOrElse(node.parents, Arr.empty), linkTo(node.id))

/** The link from `child` to the parent given. */
const linkTo =
  (child: EntryId) =>
  (parent: EntryId): ParentLink => ({ parent, child })

/** Whether a link's parent is in the ledger. */
const hasParentIn =
  (present: (key: string) => boolean) =>
  (link: ParentLink): boolean =>
    present(parentKey(link))

/** The key of a link's parent. */
const parentKey = (link: ParentLink): string => keyOf(link.parent)

/** Whether a group of links that share a parent holds more than one. */
const isShared = (links: ReadonlyArray<ParentLink>): boolean =>
  Arr.length(links) > 1

/** The fork of a group of links that share a parent. */
const forkOf = (links: Arr.NonEmptyReadonlyArray<ParentLink>) =>
  new Fork({
    parent: Arr.headNonEmpty(links).parent,
    children: Arr.sort(Arr.map(links, linkChild), EntryIdOrder),
  })

/** The child of a parent link. */
const linkChild = (link: ParentLink): EntryId => link.child
