/**
 * The index of a ledger that passed phases 1 and 2: one entry per
 * identifier, every reference resolved, one root, and write order one
 * chain. Phases 3 and 4 read it. It is built only from the sealed
 * entries of structure.ts, so nothing outside the fold builds it.
 */
import { Array as Arr, HashMap, Option, Record as Rec, pipe } from "effect"
import type { GameId } from "../domain/game.ts"
import {
  EntryKind,
  computerOf,
  type DeviceId,
  type Entry,
  type EntryId,
  type RetractAct,
} from "../domain/ledger.ts"
import {
  anchorOf,
  isUndoable,
  kindOf,
  retractionOf,
  targetOf,
} from "./fields.ts"
import { copyEntry, copyId, copySetupVersion } from "./copies.ts"
import type { SoundEntries } from "./structure.ts"

/** One version of a ledger subject. */
export interface Version<A> {
  /** The original or correcting ledger entry that supplies this version. */
  readonly id: EntryId
  /** The setup or events stored by that entry for the subject. */
  readonly content: A
}

/** The original setup version and the identity it establishes (5.2). */
export interface RootSetup<S> extends Version<S> {
  /** The game's nonempty identifier from its root act (section 5.2). */
  readonly game: GameId
}

/** Groups of identifiers under string keys. */
export type Groups = Rec.ReadonlyRecord<string, ReadonlyArray<EntryId>>

/**
 * Lookups over sealed entries, keyed by {@link keyOf} for entries and
 * {@link computerOf} for undo groups. Every lookup
 * sits in an ECMAScript private field, so no literal or copy type-checks
 * as an index. The class has no public member at all, so no assignment,
 * alias or property definition on an index reaches what it holds; it is
 * read only through the functions below, which hand out keys, numbers
 * and fresh copies (review finding mxpj4fk4-mj5dpp:F2). The write index
 * counts parents back to the setup; under the baton write order is one
 * chain, so an entry's ancestors are exactly the entries with a smaller
 * write index (design section 6.4).
 */
class Index<S, E> {
  readonly #sound: SoundEntries<S, E>
  /** Each entry by its key. */
  readonly #byKey: HashMap.HashMap<string, Entry<S, E>>
  /** Each entry's place in write order: the setup is 0. */
  readonly #writeIndex: HashMap.HashMap<string, number>
  /** The `retract` entries that target each entry, oldest first. */
  readonly #retractors: Groups
  /** The `record` entries anchored on each entry, newest first. */
  readonly #children: Groups
  /** Each computer's undoable acts across openings, newest first (6.5). */
  readonly #undoable: Groups
  /** The subject of each `correct` entry (design section 6.6). */
  readonly #subjects: HashMap.HashMap<string, EntryId>

  constructor(sound: SoundEntries<S, E>) {
    const entries = sound.entries
    this.#sound = sound
    this.#byKey = HashMap.fromIterable(Arr.map(entries, keyedEntry))
    this.#writeIndex = Arr.reduce(entries, HashMap.empty(), withDepth)
    this.#retractors = groupedBy(entries, targetOfRetraction)
    this.#children = Rec.map(groupedBy(entries, anchorOfEntry), Arr.reverse)
    this.#undoable = Rec.map(groupedBy(entries, undoableComputer), Arr.reverse)
    this.#subjects = Arr.reduce(entries, HashMap.empty(), withSubject)
  }

  /** See {@link entriesIn}. */
  static entries<S, E>(
    index: Index<S, E>,
  ): Arr.NonEmptyReadonlyArray<Entry<S, E>> {
    return Arr.map(index.#sound.entries, copyEntry)
  }

  /** See {@link keysIn}. */
  static keys<S, E>(index: Index<S, E>): ReadonlyArray<string> {
    return Arr.map(index.#sound.entries, entryKey)
  }

  /** See {@link sizeOf}. */
  static size<S, E>(index: Index<S, E>): number {
    return Arr.length(index.#sound.entries)
  }

  /** See {@link setupIn}. */
  static setup<S, E>(index: Index<S, E>): RootSetup<S> {
    const root = index.#sound.setup
    return { ...copySetupVersion(root), game: root.game }
  }

  /** See {@link entryOf}. */
  static entry<S, E>(
    index: Index<S, E>,
    key: string,
  ): Option.Option<Entry<S, E>> {
    return Option.map(HashMap.get(index.#byKey, key), copyEntry)
  }

  /** See {@link placeOf}. */
  static place<S, E>(index: Index<S, E>, key: string): Option.Option<number> {
    return HashMap.get(index.#writeIndex, key)
  }

  /** See {@link retractorKeysOf}. */
  static retractors<S, E>(
    index: Index<S, E>,
    key: string,
  ): ReadonlyArray<string> {
    return Arr.map(groupOf(index.#retractors, key), keyOf)
  }

  /** See {@link childrenOf}. */
  static children<S, E>(
    index: Index<S, E>,
    key: string,
  ): ReadonlyArray<EntryId> {
    return Arr.map(groupOf(index.#children, key), copyId)
  }

  /** See {@link undoableOf}. */
  static undoable<S, E>(
    index: Index<S, E>,
    device: DeviceId,
  ): ReadonlyArray<EntryId> {
    return Arr.map(groupOf(index.#undoable, computerOf(device)), copyId)
  }

  /** See {@link subjectOf}. */
  static subject<S, E>(
    index: Index<S, E>,
    key: string,
  ): Option.Option<EntryId> {
    return Option.map(HashMap.get(index.#subjects, key), copyId)
  }
}

/**
 * Lookups over a structurally sound ledger, keyed by {@link keyOf} for
 * entries and {@link computerOf} for undo groups.
 * Only {@link indexEntries} makes one.
 */
export type LedgerIndex<S, E> = Index<S, E>

/**
 * The lookup key of an identifier. The counter comes first and holds no
 * `@`, so two identifiers share a key only when they are equal.
 */
export const keyOf = (id: EntryId): string =>
  `${String(id.counter)}@${id.device}`

/** The index of the sealed entries of a ledger that passed phases 1, 2. */
export const indexEntries = <S, E>(
  sound: SoundEntries<S, E>,
): LedgerIndex<S, E> => new Index(sound)

/** A copy of every entry once, in the order of identifiers. */
export const entriesIn = <S, E>(
  index: LedgerIndex<S, E>,
): Arr.NonEmptyReadonlyArray<Entry<S, E>> => Index.entries(index)

/** The key of every entry once, in the order of identifiers. */
export const keysIn = <S, E>(index: LedgerIndex<S, E>): ReadonlyArray<string> =>
  Index.keys(index)

/** How many entries the ledger holds. */
export const sizeOf = <S, E>(index: LedgerIndex<S, E>): number =>
  Index.size(index)

/** A copy of the original setup version and game identity (section 5.2). */
export const setupIn = <S, E>(index: LedgerIndex<S, E>): RootSetup<S> =>
  Index.setup(index)

/** A copy of the entry under `key`, if the ledger holds one. */
export const entryOf = <S, E>(
  index: LedgerIndex<S, E>,
  key: string,
): Option.Option<Entry<S, E>> => Index.entry(index, key)

/** The place in write order of the entry under `key`; the setup is 0. */
export const placeOf = <S, E>(
  index: LedgerIndex<S, E>,
  key: string,
): Option.Option<number> => Index.place(index, key)

/** The keys of the `retract` entries that target `key`, oldest first. */
export const retractorKeysOf = <S, E>(
  index: LedgerIndex<S, E>,
  key: string,
): ReadonlyArray<string> => Index.retractors(index, key)

/** Copies of the `record` entries anchored on `key`, newest first. */
export const childrenOf = <S, E>(
  index: LedgerIndex<S, E>,
  key: string,
): ReadonlyArray<EntryId> => Index.children(index, key)

/**
 * Copies of the undoable acts of this writer's computer, newest first
 * (section 6.5). Empty when the computer has no undoable acts.
 */
export const undoableOf = <S, E>(
  index: LedgerIndex<S, E>,
  device: DeviceId,
): ReadonlyArray<EntryId> => Index.undoable(index, device)

/** A copy of the subject of the `correct` entry under `key` (6.6). */
export const subjectOf = <S, E>(
  index: LedgerIndex<S, E>,
  key: string,
): Option.Option<EntryId> => Index.subject(index, key)

/** The group under `key`, empty when there is none. */
const groupOf = (groups: Groups, key: string): ReadonlyArray<EntryId> =>
  Option.getOrElse(Rec.get(groups, key), Arr.empty)

/** The key of an entry's identifier. */
const entryKey = <S, E>(entry: Entry<S, E>): string => keyOf(entry.id)

/**
 * Whether the entry under `key` is among the first `visible` entries of
 * write order, that is, whether a writer at that point had seen it.
 */
export const isWrittenBefore = <S, E>(
  index: LedgerIndex<S, E>,
  key: string,
  visible: number,
): boolean => Option.exists(placeOf(index, key), isBefore(visible))

/** Whether a place in write order comes before `visible`. */
const isBefore =
  (visible: number) =>
  (place: number): boolean =>
    place < visible

/** An entry with its key. */
const keyedEntry = <S, E>(entry: Entry<S, E>) =>
  [keyOf(entry.id), entry] as const

/** The depths of earlier entries, with this entry's added. */
const withDepth = <S, E>(
  depths: HashMap.HashMap<string, number>,
  entry: Entry<S, E>,
): HashMap.HashMap<string, number> =>
  HashMap.set(depths, keyOf(entry.id), depthOf(depths, entry.parents))

/** The depth of a ledger entry with no parent. */
const rootDepth = 0

/** One more than the deepest parent's depth; 0 with no parent. */
const depthOf = (
  depths: HashMap.HashMap<string, number>,
  parents: ReadonlyArray<EntryId>,
): number =>
  pipe(
    Arr.getSomes(Arr.map(parents, depthIn(depths))),
    Arr.map(oneDeeper),
    Arr.reduce(rootDepth, Math.max),
  )

/** The depth of an identifier, once known. */
const depthIn =
  (depths: HashMap.HashMap<string, number>) =>
  (id: EntryId): Option.Option<number> =>
    HashMap.get(depths, keyOf(id))

/** The depth of a child of an entry at `depth`. */
const oneDeeper = (depth: number): number => depth + 1

/** The identifiers of `entries` grouped under the key `keyFor` gives. */
const groupedBy = <S, E>(
  entries: ReadonlyArray<Entry<S, E>>,
  keyFor: (entry: Entry<S, E>) => Option.Option<string>,
): Groups =>
  Rec.map(
    Arr.groupBy(
      Arr.getSomes(Arr.map(entries, keyedBy(keyFor))),
      groupKey,
    ),
    Arr.map(groupMember),
  )

/** An entry's identifier under the key `keyFor` gives, if any. */
const keyedBy =
  <S, E>(keyFor: (entry: Entry<S, E>) => Option.Option<string>) =>
  (entry: Entry<S, E>) =>
    Option.map(keyFor(entry), keyedId(entry.id))

/** An identifier under the key given. */
const keyedId = (id: EntryId) => (key: string) => ({ key, id })

/** The key of a grouped identifier. */
const groupKey = (keyed: { readonly key: string }): string => keyed.key

/** The identifier of a grouped identifier. */
const groupMember = (keyed: { readonly id: EntryId }): EntryId => keyed.id

/** The key of the entry a `retract` entry targets. */
const targetOfRetraction = <S, E>(entry: Entry<S, E>) =>
  Option.map(retractionOf(entry.act), retractionTargetKey)

/** The key of a `retract` act's target. */
const retractionTargetKey = (act: RetractAct): string => keyOf(act.target)

/** The key of a `record` entry's anchor. */
const anchorOfEntry = <S, E>(entry: Entry<S, E>) =>
  Option.map(anchorOf(entry.act), keyOf)

/** The computer of an undoable entry, as a key. */
const undoableComputer = <S, E>(entry: Entry<S, E>) =>
  isUndoable(entry.act)
    ? Option.some(computerOf(entry.id.device))
    : Option.none()

/**
 * The subjects of earlier corrections, with this one's added: the target
 * when it is a setup or record, else the target's own subject (6.6).
 */
const withSubject = <S, E>(
  subjects: HashMap.HashMap<string, EntryId>,
  entry: Entry<S, E>,
): HashMap.HashMap<string, EntryId> =>
  kindOf(entry.act) === EntryKind.enums.Correct
    ? Option.match(targetOf(entry.act), {
        onNone: () => subjects,
        onSome: subjectAdded(subjects, entry.id),
      })
    : subjects

/** `subjects` with the subject of `correction`, aimed at the target. */
const subjectAdded =
  (subjects: HashMap.HashMap<string, EntryId>, correction: EntryId) =>
  (target: EntryId): HashMap.HashMap<string, EntryId> =>
    HashMap.set(subjects, keyOf(correction), subjectAimedAt(subjects, target))

/** The subject of a correction aimed at `target`. */
const subjectAimedAt = (
  subjects: HashMap.HashMap<string, EntryId>,
  target: EntryId,
): EntryId =>
  Option.getOrElse(HashMap.get(subjects, keyOf(target)), () => target)
