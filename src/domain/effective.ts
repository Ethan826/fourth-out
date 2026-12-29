/**
 * The fold's output: the game's effective setup and events (design
 * sections 6.1 and 6.8). These are Domain types so that Format can read
 * them (design section 10).
 */
import type { Array as Arr } from "effect"
import type { GameId } from "./game.ts"
import type { Entry, EntryId } from "./ledger.ts"

/** Identifies one item in a record version (design section 6.8). */
export interface EventRef {
  /** The original record entry that the effective version belongs to. */
  readonly entry: EntryId
  /** The record itself or its correction whose content is in force. */
  readonly version: EntryId
  /** The zero-based index in the event list of that version. */
  readonly item: number
}

/** One effective event from the fold (design section 6.1). */
export interface EffectiveEvent<E> {
  /**
   * The original record, active version and item position that identify this
   * event.
   */
  readonly ref: EventRef
  /** The event taken from the record content in force. */
  readonly event: E
  /**
   * All version identifiers, original first and then corrections in identifier
   * order, including retracted corrections (design section 6.1).
   */
  readonly versions: Arr.NonEmptyReadonlyArray<EntryId>
}

/** The reference and nonempty version history supplied for a new event. */
export type EventIdentity = Pick<EffectiveEvent<unknown>, "ref" | "versions">

/** The next item in the same record and version, with its history intact. */
export const nextItem = ({ ref, versions }: EventIdentity): EventIdentity =>
  ({ ref: { ...ref, item: ref.item + 1 }, versions })

/** The effective setup from the fold (design section 6.1). */
export interface EffectiveSetup<S> {
  /** The game's nonempty identifier from its root act (section 5.2). */
  readonly game: GameId
  /** The original setup entry. */
  readonly entry: EntryId
  /** The setup entry itself or its correction whose content is in force. */
  readonly version: EntryId
  /** The setup data from the version in force. */
  readonly setup: S
  /** All version identifiers for the setup, with the original first. */
  readonly versions: Arr.NonEmptyReadonlyArray<EntryId>
}

/** The effective game from the fold (design section 6.1). */
export interface EffectiveGame<S, E> {
  /** The setup in force and its version history. */
  readonly setup: EffectiveSetup<S>
  /** Effective events in game order, empty if the fold yields no events. */
  readonly events: ReadonlyArray<EffectiveEvent<E>>
  /** The newest entry in write order, which the next act names as parent. */
  readonly head: EntryId
  /**
   * The canonical set of ledger entries in identifier order, with each entry's
   * parents in the same order.
   */
  readonly entries: Arr.NonEmptyReadonlyArray<Entry<S, E>>
}
