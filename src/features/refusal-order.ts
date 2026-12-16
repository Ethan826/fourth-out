/**
 * The canonical order of a diagnostic: by kind in the order of design
 * section 6.9, then by the identifiers each refusal reports in the order
 * of its fields, then by role, parent before anchor before target
 * (design section 6.1; coordinator ruling F3).
 */
import {
  Array as Arr,
  Equal,
  Match,
  Option,
  Order,
  Predicate,
  Record as Rec,
} from "effect"
import {
  EntryIdOrder,
  ReferenceRoles,
  type EntryId,
  type ReferenceRole,
} from "../domain/ledger.ts"
import { LedgerRefusalTags, type LedgerRefusal } from "./refusals.ts"

/** What a refusal is sorted by: kind, identifiers, then role. */
interface SortKey {
  readonly kind: number
  readonly identifiers: ReadonlyArray<ReadonlyArray<EntryId>>
  readonly role: number
}

/** The order on sort keys: kind, then identifiers, then role. */
const SortKeyOrder: Order.Order<SortKey> = Order.Struct({
  kind: Order.Number,
  identifiers: Arr.makeOrder(Arr.makeOrder(EntryIdOrder)),
  role: Order.Number,
})

/**
 * The canonical order of a diagnostic. Sorting by it makes the diagnostic
 * the same under any permutation of the entries (claim L3).
 */
export const LedgerRefusalOrder: Order.Order<LedgerRefusal> = Order.mapInput(
  SortKeyOrder,
  (refusal: LedgerRefusal): SortKey => ({
    kind: kindRank(refusal),
    identifiers: identifiersOf(refusal),
    role: roleOf(refusal),
  }),
)

/** Where a refusal's kind stands in the table of design section 6.9. */
const kindRank = (refusal: LedgerRefusal): number =>
  Option.getOrElse(
    Arr.findFirstIndex(Rec.values(LedgerRefusalTags), isTagOf(refusal)),
    () => 0,
  )

/** Whether `refusal` carries the tag given. */
const isTagOf =
  (refusal: LedgerRefusal) =>
  (tag: string): boolean =>
    Predicate.isTagged(refusal, tag)

/** Where `role` stands in {@link ReferenceRoles}: parent, anchor, target. */
const roleRank = (role: ReferenceRole): number =>
  Option.getOrElse(
    Arr.findFirstIndex(Rec.values(ReferenceRoles), Equal.equals(role)),
    () => 0,
  )

/** The identifiers a refusal reports, field by field in table order. */
const identifiersOf = (
  refusal: LedgerRefusal,
): ReadonlyArray<ReadonlyArray<EntryId>> =>
  Match.valueTags(refusal, {
    IdentifierConflict: (found) => [[found.id]],
    MissingReference: (found) => [[found.entry], [found.missing]],
    ReferenceCycle: (found) => [found.entries],
    ReferenceNotEarlier: (found) => [[found.entry], [found.reference]],
    MultipleParents: (found) => [[found.entry], found.parents],
    SetupMissing: () => [],
    MultipleRoots: (found) => [found.roots],
    SetupNotRoot: (found) => [[found.entry]],
    MissingParent: (found) => [[found.entry]],
    Fork: (found) => [[found.parent], found.children],
    AnchorNotEvent: (found) => [[found.entry], [found.anchor]],
    TargetKindMismatch: (found) => [[found.entry], [found.target]],
    CorrectionOfRetracted: (found) => [[found.entry], [found.target]],
    ReplacementKindMismatch: (found) => [[found.entry], [found.target]],
    RetractionOfRetracted: (found) => [[found.entry], [found.target]],
    UndoNotLatest: (found) => [
      [found.entry],
      [found.target],
      Option.toArray(found.expected),
    ],
  })

/** The rank of the role a refusal reports; 0 when it reports none. */
const roleOf = (refusal: LedgerRefusal): number =>
  Match.valueTags(refusal, {
    MissingReference: (found) => roleRank(found.role),
    ReferenceNotEarlier: (found) => roleRank(found.role),
    IdentifierConflict: () => 0,
    ReferenceCycle: () => 0,
    MultipleParents: () => 0,
    SetupMissing: () => 0,
    MultipleRoots: () => 0,
    SetupNotRoot: () => 0,
    MissingParent: () => 0,
    Fork: () => 0,
    AnchorNotEvent: () => 0,
    TargetKindMismatch: () => 0,
    CorrectionOfRetracted: () => 0,
    ReplacementKindMismatch: () => 0,
    RetractionOfRetracted: () => 0,
    UndoNotLatest: () => 0,
  })
