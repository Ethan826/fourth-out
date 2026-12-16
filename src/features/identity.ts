/**
 * Phase 1 (design section 6.2): an `IdentifierConflict` for each
 * identifier written with more than one content. The grouping itself
 * happens in fold.ts, the one place that reads raw entries.
 */
import { Array as Arr, Option } from "effect"
import type { Entry } from "../domain/ledger.ts"
import type { GroupedEntries } from "./fold.ts"
import { IdentifierConflict, type LedgerRefusal } from "./refusals.ts"

/**
 * `IdentifierConflict` for each identifier with two or more distinct
 * contents. A repeated entry is one variant, so the result depends only
 * on the set of entries (claims L2 to L4).
 */
export const conflictsIn = <S, E>(
  grouped: GroupedEntries<S, E>,
): ReadonlyArray<LedgerRefusal> =>
  Arr.getSomes(Arr.map(grouped.variants, conflictOf))

/** `IdentifierConflict` for an identifier with two or more contents. */
const conflictOf = <S, E>(
  variants: Arr.NonEmptyReadonlyArray<Entry<S, E>>,
): Option.Option<LedgerRefusal> =>
  Arr.length(variants) > 1
    ? Option.some(new IdentifierConflict({ id: Arr.headNonEmpty(variants).id }))
    : Option.none()
