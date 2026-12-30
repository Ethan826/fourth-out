/**
 * Phase 3 (design section 6.4): each `correct` and `retract` entry checked
 * against the ledger its writer saw, its ancestors, with the in-force rule
 * applied to that smaller ledger. A ledger this core wrote never fails it.
 */
import { Array as Arr, Equal, Match, Option } from "effect"
import {
  EntryKind,
  type CorrectAct,
  type Entry,
  type EntryId,
  type RetractAct,
} from "../domain/ledger.ts"
import {
  correctionsOf,
  kindMismatch,
  versionsIn,
  type Versions,
} from "./corrections.ts"
import { isUndo } from "./fields.ts"
import {
  entriesIn,
  keyOf,
  placeOf,
  type LedgerIndex,
} from "./ledger-index.ts"
import {
  CorrectionOfRetracted,
  RetractionOfRetracted,
  UndoNotLatest,
  type LedgerRefusal,
} from "./refusals.ts"
import {
  candidateAt,
  inForceAt,
  nothingKnown,
  type Answer,
  type Prefix,
  type RetractorLookup,
} from "./standing.ts"

/** The results of checking ledger acts in phase 3 (design section 6.4). */
export interface ActFindings<S, E> extends Versions<S, E> {
  /** Every refusal found in phase 3, or an empty array if all acts passed. */
  readonly refusals: ReadonlyArray<LedgerRefusal>
}

/**
 * Phase 3. `CorrectionOfRetracted` and `RetractionOfRetracted` for an act
 * whose target was not in force as of its writing; `UndoNotLatest` for an
 * undo whose target was not its computer's newest undoable act in force
 * then; `ReplacementKindMismatch` for events offered as a setup or the
 * reverse. Every act is checked and every refusal reported. Each act is
 * checked in the prefix of write order before it, its ancestors; the
 * checks of one act share what they learn of that prefix.
 */
export const actRefusals = <S, E>(
  index: LedgerIndex<S, E>,
  retractorsOf: RetractorLookup,
): ActFindings<S, E> => {
  const corrections = correctionsOf(index)
  const asWritten = (entry: Entry<S, E>) =>
    inForceRefusals(
      { index, visible: writeIndexOf(index, entry.id), retractorsOf },
      entry,
    )
  return {
    ...versionsIn(index, corrections),
    refusals: Arr.appendAll(
      Arr.flatMap(entriesIn(index), asWritten),
      Arr.getSomes(Arr.map(corrections, kindMismatch)),
    ),
  }
}

/** The place of `id` in write order. */
const writeIndexOf = <S, E>(index: LedgerIndex<S, E>, id: EntryId): number =>
  Option.getOrElse(placeOf(index, keyOf(id)), () => 0)

/** The refusals of one act about what was in force when it was written. */
const inForceRefusals = <S, E>(
  seen: Prefix<S, E>,
  entry: Entry<S, E>,
): ReadonlyArray<LedgerRefusal> =>
  Match.valueTags(entry.act, {
    [EntryKind.enums.Setup]: Arr.empty,
    [EntryKind.enums.Record]: Arr.empty,
    [EntryKind.enums.Correct]: (act) => correctionRefusals(seen, entry.id, act),
    [EntryKind.enums.Retract]: (act) => retractionRefusals(seen, entry.id, act),
  })

/** `CorrectionOfRetracted` when the target was out of force (ruling 11). */
const correctionRefusals = <S, E>(
  seen: Prefix<S, E>,
  entry: EntryId,
  act: CorrectAct<S, E>,
): ReadonlyArray<LedgerRefusal> =>
  inForceAt(seen, nothingKnown, act.target).answer
    ? Arr.empty()
    : [new CorrectionOfRetracted({ entry, target: act.target })]

/**
 * `RetractionOfRetracted` when the target was out of force, and, for an
 * undo, `UndoNotLatest` when the target was not the computer's newest
 * undoable act in force (design section 6.5). Both can fire at once. The
 * undo check reuses what the first check settled.
 */
const retractionRefusals = <S, E>(
  seen: Prefix<S, E>,
  entry: EntryId,
  act: RetractAct,
): ReadonlyArray<LedgerRefusal> => {
  const target = inForceAt(seen, nothingKnown, act.target)
  return Arr.appendAll(
    target.answer
      ? Arr.empty()
      : [new RetractionOfRetracted({ entry, target: act.target })],
    isUndo(act) ? undoRefusals(seen, target, entry, act.target) : Arr.empty(),
  )
}

/** `UndoNotLatest` when `target` is not what undo would retract. */
const undoRefusals = <S, E>(
  seen: Prefix<S, E>,
  before: Answer<boolean>,
  entry: EntryId,
  target: EntryId,
): ReadonlyArray<LedgerRefusal> => {
  const expected = candidateAt(seen, before.known, entry.device).answer
  return Option.exists(expected, Equal.equals(target))
    ? Arr.empty()
    : [new UndoNotLatest({ entry, target, expected })]
}
