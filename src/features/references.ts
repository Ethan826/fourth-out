/**
 * Phase 2, checks 1 and 2 (design section 6.3): every reference resolves,
 * and every resolved reference points to a smaller counter, with cycles
 * reported as cycles.
 */
import { Array as Arr, HashMap, HashSet, Option, Predicate, pipe } from "effect"
import {
  ReferenceRole,
  type EntryId,
} from "../domain/ledger.ts"
import { cyclesAmong } from "./cycles.ts"
import type { KnownEntry } from "./known.ts"
import { keyOf } from "./ledger-index.ts"
import {
  MissingReference,
  ReferenceCycle,
  ReferenceNotEarlier,
  type LedgerRefusal,
} from "./refusals.ts"

/** One reference between ledger entries. */
export interface Reference {
  /** The ledger entry that contains the reference. */
  readonly from: EntryId
  /** The kind of field that names another entry. */
  readonly role: ReferenceRole
  /** The ledger entry identifier named by the reference. */
  readonly to: EntryId
}

/** Each member's key, mapped to the key of the first member of its cycle. */
type CycleIndex = HashMap.HashMap<string, string>

/**
 * The known references of an identifier: each member of its parents, its
 * anchor and its target, where phase 1 knows them (design section 6.2).
 */
export const referencesOf = (node: KnownEntry): ReadonlyArray<Reference> =>
  Arr.flatten([
    Arr.map(
      Option.getOrElse(node.parents, Arr.empty),
      referenceFrom(node.id, ReferenceRole.enums.Parent),
    ),
    Arr.map(
      Option.toArray(node.anchor),
      referenceFrom(node.id, ReferenceRole.enums.Anchor),
    ),
    Arr.map(
      Option.toArray(node.target),
      referenceFrom(node.id, ReferenceRole.enums.Target),
    ),
  ])

/**
 * The refusals of checks 1 and 2. A reference that does not resolve is
 * `MissingReference` and takes no part in check 2. Each strongly
 * connected component of the resolved references with more than one
 * member or a self-reference is a `ReferenceCycle` (see cycles.ts). Any
 * other reference to a counter that is not smaller is
 * `ReferenceNotEarlier`.
 */
export const referenceRefusals = (
  nodes: ReadonlyArray<KnownEntry>,
): ReadonlyArray<LedgerRefusal> => {
  const ids = Arr.map(nodes, nodeId)
  const references = Arr.flatMap(nodes, referencesOf)
  const resolves = resolvesIn(HashSet.fromIterable(Arr.map(ids, keyOf)))
  const missing = Arr.filter(references, Predicate.not(resolves))
  const resolved = Arr.filter(references, resolves)
  const cycles = cyclesAmong(ids, resolved)
  const cycleOf = HashMap.fromIterable(Arr.flatMap(cycles, membersWithCycle))
  return Arr.flatten<ReadonlyArray<ReadonlyArray<LedgerRefusal>>>([
    Arr.map(missing, missingReference),
    Arr.map(cycles, referenceCycle),
    Arr.map(Arr.filter(resolved, isNotEarlierIn(cycleOf)), referenceNotEarlier),
  ])
}

/** The reference from `from` in the field `role` to its argument. */
const referenceFrom =
  (from: EntryId, role: ReferenceRole) =>
  (to: EntryId): Reference => ({ from, role, to })

/** The identifier of a known identifier. */
const nodeId = (node: KnownEntry): EntryId => node.id

/** Whether a reference names an identifier in `present`. */
const resolvesIn =
  (present: HashSet.HashSet<string>) =>
  (reference: Reference): boolean =>
    HashSet.has(present, keyOf(reference.to))

/** The refusal for a reference that does not resolve. */
const missingReference = (reference: Reference) =>
  new MissingReference({
    entry: reference.from,
    role: reference.role,
    missing: reference.to,
  })

/** The refusal for one cycle. */
const referenceCycle = (entries: Arr.NonEmptyReadonlyArray<EntryId>) =>
  new ReferenceCycle({ entries })

/** The refusal for a reference to a counter that is not smaller. */
const referenceNotEarlier = (reference: Reference) =>
  new ReferenceNotEarlier({
    entry: reference.from,
    role: reference.role,
    reference: reference.to,
  })

/** Each member's key, paired with the first member of its cycle. */
const membersWithCycle = (cycle: Arr.NonEmptyReadonlyArray<EntryId>) =>
  Arr.map(cycle, memberOfCycle(keyOf(Arr.headNonEmpty(cycle))))

/** A member's key paired with the key of its cycle. */
const memberOfCycle =
  (cycle: string) =>
  (member: EntryId): readonly [string, string] => [keyOf(member), cycle]

/**
 * Whether a resolved reference breaks check 2 outside a cycle: its
 * target's counter is not smaller, and the two ends are not in one cycle.
 */
const isNotEarlierIn =
  (cycleOf: CycleIndex) =>
  (reference: Reference): boolean =>
    reference.to.counter >= reference.from.counter &&
    !sameCycle(cycleOf, reference)

/** Whether both ends of a reference lie in one cycle. */
const sameCycle = (cycleOf: CycleIndex, reference: Reference): boolean =>
  pipe(
    HashMap.get(cycleOf, keyOf(reference.from)),
    Option.exists(isCycleOf(cycleOf, reference.to)),
  )

/** Whether `member` lies in the cycle whose key is the argument. */
const isCycleOf =
  (cycleOf: CycleIndex, member: EntryId) =>
  (cycle: string): boolean =>
    Option.contains(HashMap.get(cycleOf, keyOf(member)), cycle)
