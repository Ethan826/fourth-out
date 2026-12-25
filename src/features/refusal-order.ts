/**
 * The canonical order of a diagnostic: by kind in the order of design
 * section 6.9, then by the identifiers each refusal reports in the order
 * of its fields, then by role, parent before anchor before target
 * (design section 6.1; coordinator ruling F3).
 */
import { Array as Arr, Match, Option, Order } from "effect"
import {
  EntryIdOrder,
  ReferenceRole,
  type EntryId,
} from "../domain/ledger.ts"
import { memberOrder } from "../domain/vocabulary.ts"
import { LedgerRefusalTag, type LedgerRefusal } from "./refusals.ts"

/** What a refusal is sorted by: kind, identifiers, then role. */
interface SortKey {
  readonly kind: LedgerRefusalTag
  readonly identifiers: ReadonlyArray<ReadonlyArray<EntryId>>
  readonly role: Option.Option<ReferenceRole>
}

/** The order on sort keys: kind, then identifiers, then role. */
const SortKeyOrder: Order.Order<SortKey> = Order.Struct({
  kind: memberOrder(LedgerRefusalTag),
  identifiers: Arr.makeOrder(Arr.makeOrder(EntryIdOrder)),
  role: Option.makeOrder(memberOrder(ReferenceRole)),
})

/**
 * The canonical order of a diagnostic. Sorting by it makes the diagnostic
 * the same under any permutation of the entries (claim L3).
 */
export const LedgerRefusalOrder: Order.Order<LedgerRefusal> = Order.mapInput(
  SortKeyOrder,
  (refusal: LedgerRefusal): SortKey => ({
    kind: kindOf(refusal),
    identifiers: identifiersOf(refusal),
    role: roleOf(refusal),
  }),
)

const tag = LedgerRefusalTag.enums

/**
 * The refusal's tag, as named in the diagnostic vocabulary of design
 * section 6.9. This is a table rather than a read of the refusal's own
 * tag because the lint bans that read and asks for `Match.tag` or a
 * guard. `Match.valueTags` is exhaustive, so a refusal added to
 * refusals.ts without a row here does not compile.
 */
const kindOf = (refusal: LedgerRefusal): LedgerRefusalTag =>
  Match.valueTags(refusal, {
    [tag.IdentifierConflict]: () => tag.IdentifierConflict,
    [tag.MissingReference]: () => tag.MissingReference,
    [tag.ReferenceCycle]: () => tag.ReferenceCycle,
    [tag.ReferenceNotEarlier]: () => tag.ReferenceNotEarlier,
    [tag.MultipleParents]: () => tag.MultipleParents,
    [tag.SetupMissing]: () => tag.SetupMissing,
    [tag.MultipleRoots]: () => tag.MultipleRoots,
    [tag.SetupNotRoot]: () => tag.SetupNotRoot,
    [tag.MissingParent]: () => tag.MissingParent,
    [tag.Fork]: () => tag.Fork,
    [tag.AnchorNotEvent]: () => tag.AnchorNotEvent,
    [tag.TargetKindMismatch]: () => tag.TargetKindMismatch,
    [tag.CorrectionOfRetracted]: () => tag.CorrectionOfRetracted,
    [tag.ReplacementKindMismatch]: () => tag.ReplacementKindMismatch,
    [tag.RetractionOfRetracted]: () => tag.RetractionOfRetracted,
    [tag.UndoNotLatest]: () => tag.UndoNotLatest,
  })

/** The identifiers a refusal reports, field by field in table order. */
const identifiersOf = (
  refusal: LedgerRefusal,
): ReadonlyArray<ReadonlyArray<EntryId>> =>
  Match.valueTags(refusal, {
    [tag.IdentifierConflict]: (found) => [[found.id]],
    [tag.MissingReference]: (found) => [[found.entry], [found.missing]],
    [tag.ReferenceCycle]: (found) => [found.entries],
    [tag.ReferenceNotEarlier]: (found) => [[found.entry], [found.reference]],
    [tag.MultipleParents]: (found) => [[found.entry], found.parents],
    [tag.SetupMissing]: Arr.empty,
    [tag.MultipleRoots]: (found) => [found.roots],
    [tag.SetupNotRoot]: (found) => [[found.entry]],
    [tag.MissingParent]: (found) => [[found.entry]],
    [tag.Fork]: (found) => [[found.parent], found.children],
    [tag.AnchorNotEvent]: (found) => [[found.entry], [found.anchor]],
    [tag.TargetKindMismatch]: (found) => [[found.entry], [found.target]],
    [tag.CorrectionOfRetracted]: (found) => [[found.entry], [found.target]],
    [tag.ReplacementKindMismatch]: (found) => [[found.entry], [found.target]],
    [tag.RetractionOfRetracted]: (found) => [[found.entry], [found.target]],
    [tag.UndoNotLatest]: (found) => [
      [found.entry],
      [found.target],
      Option.toArray(found.expected),
    ],
  })

/** The reference role, when the refusal reports one. */
const roleOf = (refusal: LedgerRefusal): Option.Option<ReferenceRole> =>
  Match.value(refusal).pipe(
    Match.tag(
      tag.MissingReference,
      tag.ReferenceNotEarlier,
      (found) => Option.some(found.role),
    ),
    Match.orElse(() => Option.none()),
  )
