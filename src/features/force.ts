/**
 * What is in force, which version of a subject counts, and what undo
 * would retract (design sections 6.5 and 6.6). Each function takes a
 * ledger that passed the fold's structural checks, so needs no refusals.
 */
import { Array as Arr, Option, pipe } from "effect"
import type { DeviceId, EntryId } from "../domain/ledger.ts"
import { keyOf, setupIn, type Version } from "./ledger-index.ts"
import {
  indexOf,
  recordVersionsOf,
  setupVersionsOf,
  type CheckedLedger,
  type StructuredLedger,
} from "./sealed.ts"
import {
  candidateAt,
  inForceAt,
  nothingKnown,
  settleAll,
  statusIn,
  wholePrefix,
} from "./standing.ts"

/**
 * Whether an entry is in force: no in-force `retract` entry targets it
 * (design section 6.5). Retracting a retraction brings its target back.
 * An identifier the ledger does not hold is not in force.
 */
export const inForce = <S, E>(
  ledger: StructuredLedger<S, E>,
  id: EntryId,
): boolean =>
  inForceAt(wholePrefix(indexOf(ledger)), nothingKnown, id).answer

/**
 * Whether each entry is in force, settled once for the whole ledger from
 * the newest entry down, so that each retraction is settled before its
 * target. The same rule as {@link inForce}, in one pass.
 */
export const inForceTable = <S, E>(
  ledger: StructuredLedger<S, E>,
): ((id: EntryId) => boolean) => {
  const known = settleAll(wholePrefix(indexOf(ledger)))
  const isInForce = (id: EntryId): boolean => statusIn(known, keyOf(id))
  return isInForce
}

/**
 * The act undo on `device` would retract: the newest undoable act still
 * in force across that computer's openings, or none (design section 6.5).
 * Acts of another computer, one with a different part before the first
 * slash, are never candidates (section 13.7).
 */
export const undoCandidate = <S, E>(
  ledger: StructuredLedger<S, E>,
  device: DeviceId,
): Option.Option<EntryId> =>
  candidateAt(wholePrefix(indexOf(ledger)), nothingKnown, device).answer

/**
 * The identifier of the version in force of `subject`, a setup or record
 * entry: its in-force correction with the highest identifier, or the
 * subject itself when none is in force. A last-writer-wins register over
 * the in-force corrections (design section 6.6; Shapiro et al. 2011).
 * None when `subject` is not a setup or record entry of the ledger.
 */
export const versionInForce = <S, E>(
  ledger: CheckedLedger<S, E>,
  subject: EntryId,
): Option.Option<EntryId> =>
  pipe(
    versionsOf(ledger, subject),
    Option.map(versionInForceAmong(inForceTable(ledger))),
    Option.map(versionId),
  )

/**
 * A copy of every version of `subject`, the original first, if it has
 * versions (review finding mxpj4fk4-mj5dpp:F2).
 */
export const versionsOf = <S, E>(
  ledger: CheckedLedger<S, E>,
  subject: EntryId,
): Option.Option<Arr.NonEmptyReadonlyArray<Version<unknown>>> =>
  keyOf(subject) === keyOf(setupIn(indexOf(ledger)).id)
    ? Option.some(setupVersionsOf(ledger))
    : recordVersionsOf(ledger, keyOf(subject))

/**
 * The version in force among `versions`, the original first and the
 * corrections after it in the order of identifiers (design section 6.6).
 */
export const currentVersion = <A>(
  versions: Arr.NonEmptyReadonlyArray<Version<A>>,
  isInForce: (id: EntryId) => boolean,
): Version<A> =>
  pipe(
    Arr.findLast(Arr.drop(versions, 1), isVersionInForce(isInForce)),
    Option.getOrElse(originalOf(versions)),
  )

/** The version in force among the versions given. */
const versionInForceAmong =
  (isInForce: (id: EntryId) => boolean) =>
  <A>(versions: Arr.NonEmptyReadonlyArray<Version<A>>): Version<A> =>
    currentVersion(versions, isInForce)

/** The identifier of the entry that holds a version. */
const versionId = <A>(version: Version<A>): EntryId => version.id

/** Whether the entry that holds a version is in force. */
const isVersionInForce =
  (isInForce: (id: EntryId) => boolean) =>
  <A>(version: Version<A>): boolean =>
    isInForce(version.id)

/** The original among `versions`, the first. */
const originalOf =
  <A>(versions: Arr.NonEmptyReadonlyArray<Version<A>>) =>
  (): Version<A> =>
    Arr.headNonEmpty(versions)
