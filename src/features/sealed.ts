/**
 * The two opaque ledger types (coordinator ruling F4): a ledger that
 * passed phases 1 and 2, and one that passed phase 3 as well. Each keeps
 * its state in ECMAScript private fields and has no public member, so no
 * assignment, writable alias or property definition on one reaches its
 * state, and it is read only through the functions below, which hand out
 * the index, whose own reads copy, and fresh copies of the versions
 * (review finding mxpj4fk4-mj5dpp:F2). Neither class is exported. A
 * structured ledger is made only from the sound entries of structure.ts,
 * which only fold.ts can make, and a checked one only by running phase 3
 * on a structured one, so each still comes only from the fold's checks.
 */
import { Array as Arr, Option, Record as Rec, Result } from "effect"
import { actRefusals, type ActFindings } from "./acts.ts"
import type { Events, Versions } from "./corrections.ts"
import { copyEventsVersion, copySetupVersion } from "./frozen.ts"
import { indexEntries, type LedgerIndex, type Version } from "./ledger-index.ts"
import type { LedgerRefusal } from "./refusals.ts"
import { retractorsIn } from "./standing.ts"
import type { SoundEntries } from "./structure.ts"

/**
 * The sealed value of a ledger that passed phases 1 and 2. Its state is
 * an ECMAScript private field, so a spread, an `Object.assign` copy or a
 * literal carries none of it, and TypeScript compares a class with a
 * private field by its declaration, so none of those type-checks as this
 * class.
 */
class Structured<S, E> {
  readonly #index: LedgerIndex<S, E>

  constructor(index: LedgerIndex<S, E>) {
    this.#index = index
  }

  /** See {@link indexOf}. */
  static index<S, E>(ledger: Structured<S, E>): LedgerIndex<S, E> {
    return ledger.#index
  }
}

/** The sealed value of a ledger that passed phases 1 to 3. */
class Checked<S, E> extends Structured<S, E> {
  readonly #versions: Versions<S, E>

  constructor(index: LedgerIndex<S, E>, versions: Versions<S, E>) {
    super(index)
    this.#versions = versions
  }

  /** The versions phase 3 found. */
  static versions<S, E>(ledger: Checked<S, E>): Versions<S, E> {
    return ledger.#versions
  }
}

/**
 * A ledger that passed phases 1 and 2: one entry per identifier, every
 * reference resolved and earlier, one root that is the setup, and write
 * order one chain (design section 6.3). The helpers of order.ts and
 * force.ts take it, so they need no refusals. Only the fold's checks make
 * one, as a {@link CheckedLedger} (coordinator ruling F4).
 */
export type StructuredLedger<S, E> = Structured<S, E>

/**
 * A ledger that passed phases 1 to 3, with each subject's versions sorted
 * by identifier, the original first. Every correction of the setup holds
 * a setup and every correction of a record holds events (design 6.4).
 * Only the fold's checks make one (coordinator ruling F4).
 */
export type CheckedLedger<S, E> = Checked<S, E>

/** Seals the index of a ledger that passed phases 1 and 2. */
export const structuredOf = <S, E>(
  sound: SoundEntries<S, E>,
): StructuredLedger<S, E> => new Structured(indexEntries(sound))

/**
 * Phase 3, then the seal: every refusal phase 3 finds, in no particular
 * order, or the checked ledger. Phase 3 checks each act against the
 * entries before it in write order, its ancestors (design section 6.4).
 */
export const checkedOf = <S, E>(
  ledger: StructuredLedger<S, E>,
): Result.Result<CheckedLedger<S, E>, Arr.NonEmptyReadonlyArray<LedgerRefusal>> => {
  const index = indexOf(ledger)
  const found = actRefusals(index, retractorsIn(index))
  return Arr.isReadonlyArrayNonEmpty(found.refusals)
    ? Result.fail(found.refusals)
    : Result.succeed(sealChecked(index, found))
}

/** Seals a ledger that passed phase 3 with the versions phase 3 found. */
const sealChecked = <S, E>(
  index: LedgerIndex<S, E>,
  found: ActFindings<S, E>,
): CheckedLedger<S, E> =>
  new Checked(index, {
    setupVersions: found.setupVersions,
    recordVersions: found.recordVersions,
  })

/**
 * The ledger's index: its entries and the lookups over them. The index
 * has no public member, and each of its reads hands out keys, numbers or
 * fresh copies.
 */
export const indexOf = <S, E>(
  ledger: StructuredLedger<S, E>,
): LedgerIndex<S, E> => Structured.index(ledger)

/** A copy of the setup's versions, the original first, then by identifier. */
export const setupVersionsOf = <S, E>(
  ledger: CheckedLedger<S, E>,
): Arr.NonEmptyReadonlyArray<Version<S>> =>
  Arr.map(Checked.versions(ledger).setupVersions, copySetupVersion)

/**
 * A copy of the versions of the record under `key`, the original first,
 * then by identifier; none when `key` is not a record of the ledger.
 */
export const recordVersionsOf = <S, E>(
  ledger: CheckedLedger<S, E>,
  key: string,
): Option.Option<Arr.NonEmptyReadonlyArray<Version<Events<E>>>> =>
  Option.map(
    Rec.get(Checked.versions(ledger).recordVersions, key),
    copyEventsVersions,
  )

/** A copy of one record's versions. */
const copyEventsVersions = <E>(
  versions: Arr.NonEmptyReadonlyArray<Version<Events<E>>>,
): Arr.NonEmptyReadonlyArray<Version<Events<E>>> =>
  Arr.map(versions, copyEventsVersion)
