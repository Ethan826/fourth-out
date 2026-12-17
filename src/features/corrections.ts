/**
 * Corrections and the versions they make (design section 6.6): each
 * `correct` entry's subject, whether its replacement is of its subject's
 * kind (phase 3), and every subject's versions, the original first.
 */
import {
  Array as Arr,
  Match,
  Option,
  Record as Rec,
  pipe,
} from "effect"
import {
  EntryKind,
  type Content,
  type CorrectAct,
  type Entry,
  type EntryId,
  type EventsContent,
} from "../domain/ledger.ts"
import { kindOf } from "./fields.ts"
import {
  entriesIn,
  entryOf,
  keyOf,
  setupIn,
  subjectOf,
  type LedgerIndex,
  type Version,
} from "./ledger-index.ts"
import { ReplacementKindMismatch, type LedgerRefusal } from "./refusals.ts"

/** A record's events. */
export type Events<E> = EventsContent<E>["events"]

/** A `correct` entry with the subject it gives a new version of (6.6). */
export interface Correction<S, E> {
  /** The identifier of the correction entry that supplies this version. */
  readonly id: EntryId
  /** The entry the correction names, which may itself be a correction. */
  readonly target: EntryId
  /** The original setup or record entry that the correction revises. */
  readonly subject: EntryId
  /** The kind of the original entry, used to check the replacement's kind. */
  readonly subjectKind: EntryKind
  /** The new setup or events supplied by the correction. */
  readonly replacement: Content<S, E>
}

/** The versions of every setup and record subject. */
export interface Versions<S, E> {
  /**
   * The original setup followed by the setup corrections in entry identifier
   * order.
   */
  readonly setupVersions: Arr.NonEmptyReadonlyArray<Version<S>>
  /**
   * Versions by original record key, with the original first and corrections
   * in entry identifier order.
   */
  readonly recordVersions: Rec.ReadonlyRecord<
    string,
    Arr.NonEmptyReadonlyArray<Version<Events<E>>>
  >
}

/** A record version, keyed by its subject. */
interface KeyedVersion<E> {
  readonly key: string
  readonly version: Version<Events<E>>
}

/** Every `correct` entry of the index with its subject, by identifier. */
export const correctionsOf = <S, E>(
  index: LedgerIndex<S, E>,
): ReadonlyArray<Correction<S, E>> =>
  Arr.getSomes(Arr.map(entriesIn(index), correctionIn(index)))

/**
 * `ReplacementKindMismatch` for a correction whose replacement is events
 * offered for a setup, or a setup offered for a record (design 6.4).
 */
export const kindMismatch = <S, E>(
  correction: Correction<S, E>,
): Option.Option<LedgerRefusal> =>
  contentKindOf(correction.replacement) === correction.subjectKind
    ? Option.none()
    : Option.some(
        new ReplacementKindMismatch({
          entry: correction.id,
          target: correction.target,
        }),
      )

/**
 * Every subject's versions: the original, then each correction of it
 * whose replacement is of its kind, in the order of identifiers. A
 * correction of the other kind is refused by {@link kindMismatch}.
 */
export const versionsIn = <S, E>(
  index: LedgerIndex<S, E>,
  corrections: ReadonlyArray<Correction<S, E>>,
): Versions<S, E> => ({
  setupVersions: Arr.prepend(
    Arr.getSomes(Arr.map(corrections, setupVersionOf)),
    setupIn(index),
  ),
  recordVersions: Rec.map(
    Arr.groupBy(
      Arr.appendAll(
        Arr.getSomes(Arr.map(entriesIn(index), originalOf)),
        Arr.getSomes(Arr.map(corrections, recordVersionOf)),
      ),
      keyOfVersion,
    ),
    Arr.map(versionOfKeyed),
  ),
})

/** A `correct` entry with its subject, when the entry given is one. */
const correctionIn =
  <S, E>(index: LedgerIndex<S, E>) =>
  (entry: Entry<S, E>): Option.Option<Correction<S, E>> =>
    Match.valueTags(entry.act, {
      [EntryKind.enums.Setup]: () => Option.none(),
      [EntryKind.enums.Record]: () => Option.none(),
      [EntryKind.enums.Retract]: () => Option.none(),
      [EntryKind.enums.Correct]: (act) => correctionWith(index, entry.id, act),
    })

/** The `correct` entry `id` with act `act`, with its subject's entry. */
const correctionWith = <S, E>(
  index: LedgerIndex<S, E>,
  id: EntryId,
  act: CorrectAct<S, E>,
): Option.Option<Correction<S, E>> =>
  pipe(
    subjectOf(index, keyOf(id)),
    Option.flatMap(entryIn(index)),
    Option.map(correctionOfSubject(id, act)),
  )

/** The entry of an identifier in the index. */
const entryIn =
  <S, E>(index: LedgerIndex<S, E>) =>
  (id: EntryId): Option.Option<Entry<S, E>> =>
    entryOf(index, keyOf(id))

/** The correction `id` with act `act`, of the subject entry given. */
const correctionOfSubject =
  <S, E>(id: EntryId, act: CorrectAct<S, E>) =>
  (subject: Entry<S, E>): Correction<S, E> => ({
    id,
    target: act.target,
    subject: subject.id,
    subjectKind: kindOf(subject.act),
    replacement: act.replacement,
  })

/** The kind of entry whose content a replacement can be. */
const contentKindOf = <S, E>(content: Content<S, E>): EntryKind =>
  Match.valueTags(content, {
    [EntryKind.enums.Setup]: () => EntryKind.enums.Setup,
    [EntryKind.enums.Record]: () => EntryKind.enums.Record,
  })

/** A setup version, when a correction of the setup holds a setup. */
const setupVersionOf = <S, E>(
  correction: Correction<S, E>,
): Option.Option<Version<S>> =>
  Match.valueTags(correction.replacement, {
    [EntryKind.enums.Setup]: (content) =>
      correction.subjectKind === EntryKind.enums.Setup
        ? Option.some({ id: correction.id, content: content.setup })
        : Option.none(),
    [EntryKind.enums.Record]: () => Option.none(),
  })

/** A record version, when a correction of a record holds events. */
const recordVersionOf = <S, E>(
  correction: Correction<S, E>,
): Option.Option<KeyedVersion<E>> =>
  Match.valueTags(correction.replacement, {
    [EntryKind.enums.Setup]: () => Option.none(),
    [EntryKind.enums.Record]: (content) =>
      correction.subjectKind === EntryKind.enums.Record
        ? Option.some({
            key: keyOf(correction.subject),
            version: { id: correction.id, content: content.events },
          })
        : Option.none(),
  })

/** A `record` entry's original version. */
const originalOf = <S, E>(
  entry: Entry<S, E>,
): Option.Option<KeyedVersion<E>> =>
  Match.valueTags(entry.act, {
    [EntryKind.enums.Setup]: () => Option.none(),
    [EntryKind.enums.Correct]: () => Option.none(),
    [EntryKind.enums.Retract]: () => Option.none(),
    [EntryKind.enums.Record]: (act) =>
      Option.some({
        key: keyOf(entry.id),
        version: { id: entry.id, content: act.events },
      }),
  })

/** The subject key of a keyed version. */
const keyOfVersion = <E>(keyed: KeyedVersion<E>): string => keyed.key

/** The version of a keyed version. */
const versionOfKeyed = <E>(keyed: KeyedVersion<E>): Version<Events<E>> =>
  keyed.version
