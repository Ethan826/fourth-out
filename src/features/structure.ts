/**
 * Phases 1 and 2 (design sections 6.2 and 6.3) over the grouped entries,
 * and the sealed value of a ledger that passes them. Only
 * {@link soundEntries} makes that value, and it takes only the grouping
 * that fold.ts makes, so no function here accepts a plain collection of
 * entries (coordinator ruling R2(6)).
 */
import { Array as Arr, Option, Order, Result, pipe } from "effect"
import {
  EntryIdOrder, type Entry, type EntryId, type SetupAct,
} from "../domain/ledger.ts"
import { setupOf } from "./fields.ts"
import type { GroupedEntries } from "./fold.ts"
import { conflictsIn } from "./identity.ts"
import { knownEntries } from "./known.ts"
import type { RootSetup } from "./ledger-index.ts"
import { referenceRefusals } from "./references.ts"
import { SetupMissing, type LedgerRefusal } from "./refusals.ts"
import { shapeRefusals } from "./shape.ts"

/** Every refusal phases 1 and 2 find, in no particular order. */
type Refusals = Arr.NonEmptyReadonlyArray<LedgerRefusal>

/**
 * The sealed entries of a ledger that passed phases 1 and 2. Its state is
 * in ECMAScript private fields, so no literal or copy type-checks as it.
 * Only the index of ledger-index.ts reads it, and never hands out what
 * it holds (review finding mxpj4fk4-mj5dpp:F2).
 */
class Sound<S, E> {
  readonly #entries: Arr.NonEmptyReadonlyArray<Entry<S, E>>
  readonly #setup: RootSetup<S>

  constructor(
    entries: Arr.NonEmptyReadonlyArray<Entry<S, E>>,
    setup: RootSetup<S>,
  ) {
    this.#entries = entries
    this.#setup = setup
  }

  /** Every entry once, in canonical form, in the order of identifiers. */
  get entries(): Arr.NonEmptyReadonlyArray<Entry<S, E>> {
    return this.#entries
  }

  /** The setup entry, the one root, and its original setup. */
  get setup(): RootSetup<S> {
    return this.#setup
  }
}

/**
 * The entries of a ledger that passed phases 1 and 2: one entry per
 * identifier, every reference resolved and earlier, one root that is the
 * setup, and write order one chain (design section 6.3). Only
 * {@link soundEntries} makes one.
 */
export type SoundEntries<S, E> = Sound<S, E>

/**
 * Phases 1 and 2: every refusal they find, each check run on its own, or
 * the sealed entries when there is none. Phase 2 has then found exactly
 * one setup with no parent; were there none, this reports `SetupMissing`.
 */
export const soundEntries = <S, E>(
  grouped: GroupedEntries<S, E>,
): Result.Result<SoundEntries<S, E>, Refusals> => {
  const known = knownEntries(grouped)
  const refusals = Arr.flatten<ReadonlyArray<ReadonlyArray<LedgerRefusal>>>([
    conflictsIn(grouped),
    referenceRefusals(known),
    shapeRefusals(known),
  ])
  return Arr.isReadonlyArrayNonEmpty(refusals)
    ? Result.fail(refusals)
    : sealed(Arr.map(grouped.variants, Arr.headNonEmpty))
}

/** The identifier of an entry. */
const idOfEntry = (entry: { readonly id: EntryId }): EntryId => entry.id

/** The order of entries by identifier. */
const entryOrder = Order.mapInput(EntryIdOrder, idOfEntry)

/** Seals the one entry of each identifier, rooted at the setup. */
const sealed = <S, E>(
  entries: ReadonlyArray<Entry<S, E>>,
): Result.Result<SoundEntries<S, E>, Refusals> => {
  const sorted = Arr.sort(entries, entryOrder)
  return pipe(
    Arr.head(Arr.getSomes(Arr.map(sorted, rootOf))),
    Option.flatMap(soundWithRoot(sorted)),
    Result.fromOption(setupMissing),
  )
}

/** The refusals of a ledger with no setup. */
const setupMissing = (): Refusals => [new SetupMissing()]

/** The setup and its content, when `entry` is a setup with no parent. */
const rootOf = <S, E>(entry: Entry<S, E>): Option.Option<RootSetup<S>> =>
  Arr.isReadonlyArrayEmpty(entry.parents)
    ? Option.map(setupOf(entry.act), versionAt(entry.id))
    : Option.none()

/** The identity and initial setup held by the root (section 5.2). */
const versionAt =
  (id: EntryId) =>
  <S>({ game, setup }: SetupAct<S>): RootSetup<S> =>
    ({ id, game, content: setup })

/** The sealed entries of `sorted`, when it has an entry, rooted at `setup`. */
const soundWithRoot =
  <S, E>(sorted: ReadonlyArray<Entry<S, E>>) =>
  (setup: RootSetup<S>): Option.Option<SoundEntries<S, E>> =>
    Arr.isReadonlyArrayNonEmpty(sorted)
      ? Option.some(new Sound(sorted, setup))
      : Option.none()
