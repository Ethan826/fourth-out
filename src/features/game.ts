/**
 * Phase 4 (design sections 6.5 to 6.8): the effective game of a checked
 * ledger. The walk of game order, each in-force `record` entry replaced
 * by the events of its version in force.
 */
import { Array as Arr, Option, Order } from "effect"
import type {
  EffectiveEvent,
  EffectiveGame,
} from "../domain/effective.ts"
import type { Entry, EntryId } from "../domain/ledger.ts"
import type { Events } from "./corrections.ts"
import { currentVersion, inForceTable } from "./force.ts"
import {
  entriesIn,
  keyOf,
  placeOf,
  setupIn,
  type LedgerIndex,
  type Version,
} from "./ledger-index.ts"
import { gameOrder } from "./order.ts"
import {
  indexOf,
  recordVersionsOf,
  setupVersionsOf,
  type CheckedLedger,
} from "./sealed.ts"

/** Whether the entry with an identifier is in force. */
type InForce = (id: EntryId) => boolean

/**
 * The effective game (design section 6.1): the setup in its version in
 * force; the effective events in game order, each with its `EventRef`
 * (section 6.8); the head, the last entry of write order; and the
 * canonical entries. Built from fresh copies, so it shares nothing with
 * the ledger but the caller's own setup and event values (review finding
 * mxpj4fk4-mj5dpp:F2).
 */
export const effectiveGame = <S, E>(
  ledger: CheckedLedger<S, E>,
): EffectiveGame<S, E> => {
  const index = indexOf(ledger)
  const root = setupIn(index)
  const isInForce = inForceTable(ledger)
  const setupVersions = setupVersionsOf(ledger)
  const setup = currentVersion(setupVersions, isInForce)
  const entries = entriesIn(index)
  return {
    setup: {
      game: root.game,
      entry: root.id,
      version: setup.id,
      setup: setup.content,
      versions: Arr.map(setupVersions, versionId),
    },
    events: Arr.flatMap(gameOrder(ledger), eventsIn(ledger, isInForce)),
    head: headOf(index, entries).id,
    entries,
  }
}

/** The identifier of a version. */
const versionId = <A>(version: Version<A>): EntryId => version.id

/**
 * The effective events of the walk's entry `id`: none unless it is a
 * `record` entry in force; else its version in force's events, numbered
 * from 0 (design section 6.8).
 */
const eventsIn =
  <S, E>(ledger: CheckedLedger<S, E>, isInForce: InForce) =>
  (id: EntryId): ReadonlyArray<EffectiveEvent<E>> =>
    isInForce(id)
      ? Option.match(recordVersionsOf(ledger, keyOf(id)), {
          onNone: Arr.empty,
          onSome: versionEvents(id, isInForce),
        })
      : Arr.empty()

/** The events of the version in force among a record's versions. */
const versionEvents =
  (entry: EntryId, isInForce: InForce) =>
  <E>(
    versions: Arr.NonEmptyReadonlyArray<Version<Events<E>>>,
  ): ReadonlyArray<EffectiveEvent<E>> => {
    const version = currentVersion(versions, isInForce)
    const ids = Arr.map(versions, versionId)
    return Arr.map(version.content, effectiveEvent(entry, version.id, ids))
  }

/** The effective event at place `item` of the version `version`. */
const effectiveEvent =
  (
    entry: EntryId,
    version: EntryId,
    versions: Arr.NonEmptyReadonlyArray<EntryId>,
  ) =>
  <E>(event: E, item: number): EffectiveEvent<E> => ({
    ref: { entry, version, item },
    event,
    versions,
  })

/** The head: the entry last in write order (design section 6.1). */
const headOf = <S, E>(
  index: LedgerIndex<S, E>,
  entries: Arr.NonEmptyReadonlyArray<Entry<S, E>>,
): Entry<S, E> =>
  Arr.max(entries, Order.mapInput(Order.Number, writePlaceIn(index)))

/** An entry's place in write order. */
const writePlaceIn =
  <S, E>(index: LedgerIndex<S, E>) =>
  (entry: Entry<S, E>): number =>
    Option.getOrElse(placeOf(index, keyOf(entry.id)), () => 0)
