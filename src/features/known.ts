/**
 * What phase 2 knows of each identifier (design section 6.2). An
 * identifier with one content is known in full. An identifier in conflict
 * is known only in the fields on which all its variants agree.
 */
import { Array as Arr, Equal, Option, pipe } from "effect"
import type { Entry, EntryId, EntryKind } from "../domain/ledger.ts"
import { anchorOf, kindOf, targetOf } from "./fields.ts"
import type { GroupedEntries } from "./fold.ts"

/** An identifier with the fields phase 2 may rely on (design 6.2). */
export interface KnownEntry {
  /** The identifier shared by the entries under consideration. */
  readonly id: EntryId
  /** The entry kind if every variant agrees, or none if the kinds differ. */
  readonly kind: Option.Option<EntryKind>
  /**
   * The agreed parent set in canonical order, or none if the variants
   * disagree. An agreed root has an empty set.
   */
  readonly parents: Option.Option<ReadonlyArray<EntryId>>
  /**
   * The record anchor if every variant supplies the same one, or none
   * otherwise.
   */
  readonly anchor: Option.Option<EntryId>
  /**
   * The correction or retraction target if every variant supplies the same
   * one, or none otherwise.
   */
  readonly target: Option.Option<EntryId>
}

/**
 * What phase 2 knows of each identifier in the grouping that fold.ts
 * makes, one {@link KnownEntry} per identifier, in no particular order.
 */
export const knownEntries = <S, E>(
  grouped: GroupedEntries<S, E>,
): ReadonlyArray<KnownEntry> => Arr.map(grouped.variants, knownEntry)

/**
 * The known fields of one identifier, given its distinct variants. Each
 * field is known when every variant has it with one value: the kind, the
 * set of parents (already each parent once, in canonical order), the
 * anchor, the target.
 * The result depends only on the set of variants (ruling R15).
 */
const knownEntry = <S, E>(
  variants: Arr.NonEmptyReadonlyArray<Entry<S, E>>,
): KnownEntry => ({
  id: Arr.headNonEmpty(variants).id,
  kind: agreed(Arr.map(variants, kindOfEntry)),
  parents: agreed(Arr.map(variants, parentsOf)),
  anchor: agreedPresent(Arr.map(variants, anchorOfEntry)),
  target: agreedPresent(Arr.map(variants, targetOfEntry)),
})

/** The one value all of `values` share, if they share one. */
const agreed = <A>(values: Arr.NonEmptyReadonlyArray<A>): Option.Option<A> =>
  Arr.every(values, Equal.equals(Arr.headNonEmpty(values)))
    ? Option.some(Arr.headNonEmpty(values))
    : Option.none()

/** The one value every variant has, when each has it and all agree. */
const agreedPresent = <A>(
  values: Arr.NonEmptyReadonlyArray<Option.Option<A>>,
): Option.Option<A> => pipe(agreed(values), Option.flatten)

/** An entry's kind. */
const kindOfEntry = <S, E>(entry: Entry<S, E>) => kindOf(entry.act)

/** An entry's parents. */
const parentsOf = <S, E>(entry: Entry<S, E>) => entry.parents

/** An entry's anchor, if it has one. */
const anchorOfEntry = <S, E>(entry: Entry<S, E>) => anchorOf(entry.act)

/** An entry's target, if it has one. */
const targetOfEntry = <S, E>(entry: Entry<S, E>) => targetOf(entry.act)
