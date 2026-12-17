/**
 * The sixteen refusals of the fold (design section 6.9). Each is a tagged
 * error; the fold returns them as values and never throws them.
 */
import { Data, Schema, type Array as Arr, type Option } from "effect"
import type { EntryId, ReferenceRole } from "../domain/ledger.ts"

/**
 * The refusal tags, in the order of the table in design section 6.9,
 * which is the first key of a diagnostic's canonical order.
 */
export const LedgerRefusalTag = Schema.Enum({
  IdentifierConflict: "IdentifierConflict",
  MissingReference: "MissingReference",
  ReferenceCycle: "ReferenceCycle",
  ReferenceNotEarlier: "ReferenceNotEarlier",
  MultipleParents: "MultipleParents",
  SetupMissing: "SetupMissing",
  MultipleRoots: "MultipleRoots",
  SetupNotRoot: "SetupNotRoot",
  MissingParent: "MissingParent",
  Fork: "Fork",
  AnchorNotEvent: "AnchorNotEvent",
  TargetKindMismatch: "TargetKindMismatch",
  CorrectionOfRetracted: "CorrectionOfRetracted",
  ReplacementKindMismatch: "ReplacementKindMismatch",
  RetractionOfRetracted: "RetractionOfRetracted",
  UndoNotLatest: "UndoNotLatest",
})

/** The tag of a refusal the ledger fold reports. */
export type LedgerRefusalTag = typeof LedgerRefusalTag.Type

/** Phase 1: one identifier with two different contents (6.2). */
export class IdentifierConflict extends Data.TaggedError(
  LedgerRefusalTag.enums.IdentifierConflict,
)<{ readonly id: EntryId }> {}

/** Phase 2: a reference to an identifier not in the ledger (6.3, 1). */
export class MissingReference extends Data.TaggedError(
  LedgerRefusalTag.enums.MissingReference,
)<{
  readonly entry: EntryId
  readonly role: ReferenceRole
  readonly missing: EntryId
}> {}

/**
 * Phase 2: entries whose references form a cycle, one strongly connected
 * component with more than one member or a self-reference (6.3, 2).
 */
export class ReferenceCycle extends Data.TaggedError(
  LedgerRefusalTag.enums.ReferenceCycle,
)<{ readonly entries: Arr.NonEmptyReadonlyArray<EntryId> }> {}

/** Phase 2: a reference outside a cycle to a counter not smaller (6.3). */
export class ReferenceNotEarlier extends Data.TaggedError(
  LedgerRefusalTag.enums.ReferenceNotEarlier,
)<{
  readonly entry: EntryId
  readonly role: ReferenceRole
  readonly reference: EntryId
}> {}

/** Phase 2: an entry with two or more parents, a merge (6.3, check 3). */
export class MultipleParents extends Data.TaggedError(
  LedgerRefusalTag.enums.MultipleParents,
)<{
  readonly entry: EntryId
  readonly parents: Arr.NonEmptyReadonlyArray<EntryId>
}> {}

/** Phase 2: no setup entry, and no identifier of unknown kind (F3). */
export class SetupMissing extends Data.TaggedError(
  LedgerRefusalTag.enums.SetupMissing,
) {}

/** Phase 2: two or more setups with no parents, all listed (6.3, 4). */
export class MultipleRoots extends Data.TaggedError(
  LedgerRefusalTag.enums.MultipleRoots,
)<{ readonly roots: Arr.NonEmptyReadonlyArray<EntryId> }> {}

/** Phase 2: a setup with a parent (6.3, check 4). */
export class SetupNotRoot extends Data.TaggedError(
  LedgerRefusalTag.enums.SetupNotRoot,
)<{ readonly entry: EntryId }> {}

/** Phase 2: an entry other than a setup with no parent (6.3, check 4). */
export class MissingParent extends Data.TaggedError(
  LedgerRefusalTag.enums.MissingParent,
)<{ readonly entry: EntryId }> {}

/** Phase 2: two or more entries written after one parent (6.3, 5). */
export class Fork extends Data.TaggedError(LedgerRefusalTag.enums.Fork)<{
  readonly parent: EntryId
  readonly children: Arr.NonEmptyReadonlyArray<EntryId>
}> {}

/** Phase 2: an anchor on an entry that is not a setup or record (6.3). */
export class AnchorNotEvent extends Data.TaggedError(
  LedgerRefusalTag.enums.AnchorNotEvent,
)<{ readonly entry: EntryId; readonly anchor: EntryId }> {}

/** Phase 2: a target of a kind its act may not name (6.3, check 6). */
export class TargetKindMismatch extends Data.TaggedError(
  LedgerRefusalTag.enums.TargetKindMismatch,
)<{ readonly entry: EntryId; readonly target: EntryId }> {}

/** Phase 3: a correction whose target was not in force (6.4). */
export class CorrectionOfRetracted extends Data.TaggedError(
  LedgerRefusalTag.enums.CorrectionOfRetracted,
)<{ readonly entry: EntryId; readonly target: EntryId }> {}

/** Phase 3: a replacement of another kind than its subject (6.4). */
export class ReplacementKindMismatch extends Data.TaggedError(
  LedgerRefusalTag.enums.ReplacementKindMismatch,
)<{ readonly entry: EntryId; readonly target: EntryId }> {}

/** Phase 3: a retraction whose target was not in force (6.4). */
export class RetractionOfRetracted extends Data.TaggedError(
  LedgerRefusalTag.enums.RetractionOfRetracted,
)<{ readonly entry: EntryId; readonly target: EntryId }> {}

/**
 * Phase 3: an undo whose target was not its writer's newest undoable act
 * in force; `expected` is that act, or none when there was none (6.4).
 */
export class UndoNotLatest extends Data.TaggedError(
  LedgerRefusalTag.enums.UndoNotLatest,
)<{
  readonly entry: EntryId
  readonly target: EntryId
  readonly expected: Option.Option<EntryId>
}> {}

/** Any refusal of the fold (design section 6.9). */
export type LedgerRefusal =
  | IdentifierConflict
  | MissingReference
  | ReferenceCycle
  | ReferenceNotEarlier
  | MultipleParents
  | SetupMissing
  | MultipleRoots
  | SetupNotRoot
  | MissingParent
  | Fork
  | AnchorNotEvent
  | TargetKindMismatch
  | CorrectionOfRetracted
  | ReplacementKindMismatch
  | RetractionOfRetracted
  | UndoNotLatest
