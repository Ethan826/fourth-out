/**
 * The fold's output: the game's effective setup and events (design
 * sections 6.1 and 6.8). These are Domain types so that Format can read
 * them (design section 10).
 */
import type { Array as Arr } from "effect"
import type { Entry, EntryId } from "./ledger.ts"

/**
 * Where an effective event comes from: its `record` entry, the entry whose
 * content is in force (the record itself or a correction of it), and its
 * place in that content, counted from 0 (design section 6.8).
 */
export interface EventRef {
  readonly entry: EntryId
  readonly version: EntryId
  readonly item: number
}

/**
 * One effective event: its reference, the event, and the identifiers of
 * every version of its entry, the original first and then each correction
 * of it, retracted or not, in the order of identifiers (design 6.1).
 */
export interface EffectiveEvent<E> {
  readonly ref: EventRef
  readonly event: E
  readonly versions: Arr.NonEmptyReadonlyArray<EntryId>
}

/**
 * The effective setup: the setup entry, the version in force (the setup
 * itself or a correction of it), that version's setup, and every version
 * of it, the original first (design section 6.1).
 */
export interface EffectiveSetup<S> {
  readonly entry: EntryId
  readonly version: EntryId
  readonly setup: S
  readonly versions: Arr.NonEmptyReadonlyArray<EntryId>
}

/**
 * The effective game (design section 6.1): the setup; the effective events
 * in game order; the head, the newest entry in write order, which the next
 * act names as parent; and the canonical set of entries, in the order of
 * identifiers with each entry's parents in that order too.
 */
export interface EffectiveGame<S, E> {
  readonly setup: EffectiveSetup<S>
  readonly events: ReadonlyArray<EffectiveEvent<E>>
  readonly head: EntryId
  readonly entries: Arr.NonEmptyReadonlyArray<Entry<S, E>>
}
