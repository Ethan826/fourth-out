/**
 * The fold (design section 6): from any collection of entries to the
 * effective game, or to every refusal. `foldLedger` and `checkLedger` are
 * the only functions that accept an unchecked collection of entries, and
 * this module is the only place that groups raw entries. Each later stage
 * takes a sealed value that only the stage before can make:
 * {@link GroupedEntries}, then the sound entries of structure.ts, then
 * the index of ledger-index.ts and the two opaque ledger types of
 * sealed.ts.
 */
import { Array as Arr, Record as Rec, Result, pipe } from "effect"
import type { EffectiveGame } from "../domain/effective.ts"
import type { Entry } from "../domain/ledger.ts"
import { copyEntry } from "./copies.ts"
import { effectiveGame } from "./game.ts"
import { keyOf } from "./ledger-index.ts"
import { LedgerRefusalOrder } from "./refusal-order.ts"
import type { LedgerRefusal } from "./refusals.ts"
import { checkedOf, structuredOf, type CheckedLedger } from "./sealed.ts"
import { soundEntries } from "./structure.ts"

export {
  AnchorNotEvent,
  CorrectionOfRetracted,
  Fork,
  IdentifierConflict,
  MissingParent,
  MissingReference,
  MultipleParents,
  MultipleRoots,
  ReferenceCycle,
  ReferenceNotEarlier,
  ReplacementKindMismatch,
  RetractionOfRetracted,
  SetupMissing,
  SetupNotRoot,
  TargetKindMismatch,
  UndoNotLatest,
  type LedgerRefusal,
} from "./refusals.ts"
export type { CheckedLedger, StructuredLedger } from "./sealed.ts"

/**
 * The sealed grouping of raw entries by identifier. Its state is an
 * ECMAScript private field, so no literal or copy type-checks as it. It
 * holds the fold's own copies of the entries, never the caller's objects
 * (review finding mxpj4fk4-mj5dpp:F2).
 */
class Grouped<S, E> {
  readonly #variants: ReadonlyArray<Arr.NonEmptyReadonlyArray<Entry<S, E>>>

  constructor(
    variants: ReadonlyArray<Arr.NonEmptyReadonlyArray<Entry<S, E>>>,
  ) {
    this.#variants = variants
  }

  /** The distinct contents written under each identifier. */
  get variants(): ReadonlyArray<Arr.NonEmptyReadonlyArray<Entry<S, E>>> {
    return this.#variants
  }
}

/**
 * Entries grouped by identifier (design section 6.2): for each identifier
 * the distinct contents written under it, each in canonical form, groups
 * in no particular order. Phases 1 and 2 take it. Only
 * {@link checkLedger} makes one, so no other exported function accepts an
 * unchecked collection of entries (coordinator ruling R2(6)).
 */
export type GroupedEntries<S, E> = Grouped<S, E>

/** A nonempty diagnostic in the canonical order of design section 6.9. */
export type Diagnostic = Arr.NonEmptyReadonlyArray<LedgerRefusal>

/**
 * Phases 1 to 3 (design sections 6.2 to 6.4). The input is any finite
 * collection, with repeats; the result depends only on the set. Phases 1
 * and 2 run every check and report every defect; phase 3 runs only when
 * they find none. Refusals come sorted (coordinator ruling F3).
 */
export const checkLedger = <S, E>(
  entries: Iterable<Entry<S, E>>,
): Result.Result<CheckedLedger<S, E>, Diagnostic> =>
  pipe(
    soundEntries(groupEntries(entries)),
    Result.map(structuredOf),
    Result.flatMap(checkedOf),
    Result.mapError(sortedRefusals),
  )

/**
 * The fold: phases 1 to 3, then phase 4, the effective game (design
 * sections 6.5 to 6.8). Never throws, and never drops or repairs an entry.
 */
export const foldLedger = <S, E>(
  entries: Iterable<Entry<S, E>>,
): Result.Result<EffectiveGame<S, E>, Diagnostic> =>
  Result.map(checkLedger(entries), effectiveGame)

/**
 * Phase 1's grouping (design section 6.2): the distinct variants of each
 * identifier, each a copy in canonical form. A repeated entry is one
 * variant, so the result depends only on the set of entries (claims L2
 * to L4).
 */
const groupEntries = <S, E>(entries: Iterable<Entry<S, E>>): Grouped<S, E> =>
  new Grouped(
    Arr.map(
      Rec.values(Arr.groupBy(Arr.map(iterated(entries), copyEntry), entryKey)),
      Arr.dedupe,
    ),
  )

/**
 * The entries the input's iterator yields, read once (coordinator ruling
 * F2). A spread always calls the iterator, where `Arr.fromIterable`
 * returns an array as it is and a later step would read its indexed
 * elements instead (review finding mxpj4fk4-mj5dpp:F1).
 */
const iterated = <A>(items: Iterable<A>): ReadonlyArray<A> => [...items]

/** The key of an entry's identifier. */
const entryKey = <S, E>(entry: Entry<S, E>): string => keyOf(entry.id)

/** Refusals in the canonical order of design section 6.9. */
const sortedRefusals = (
  refusals: Arr.NonEmptyReadonlyArray<LedgerRefusal>,
): Diagnostic => Arr.sort(refusals, LedgerRefusalOrder)
