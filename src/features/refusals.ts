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
)<{
  /** The identifier shared by entries with different contents. */
  readonly id: EntryId
}> {}

/** Phase 2: a reference to an identifier not in the ledger (6.3, 1). */
export class MissingReference extends Data.TaggedError(
  LedgerRefusalTag.enums.MissingReference,
)<{
  /** The entry containing the unresolved reference. */
  readonly entry: EntryId
  /** The kind of reference that could not be resolved. */
  readonly role: ReferenceRole
  /** The identifier named by the unresolved reference. */
  readonly missing: EntryId
}> {}

/** Phase 2 found a cycle among references. */
export class ReferenceCycle extends Data.TaggedError(
  LedgerRefusalTag.enums.ReferenceCycle,
)<{
  /**
   * The entry identifiers in one strongly connected component with multiple
   * members or a self-reference (design section 6.3, check 2).
   */
  readonly entries: Arr.NonEmptyReadonlyArray<EntryId>
}> {}

/** Phase 2: a reference outside a cycle to a counter not smaller (6.3). */
export class ReferenceNotEarlier extends Data.TaggedError(
  LedgerRefusalTag.enums.ReferenceNotEarlier,
)<{
  /** The entry containing the reference to a counter that is not smaller. */
  readonly entry: EntryId
  /** The kind of reference that violates write order. */
  readonly role: ReferenceRole
  /**
   * The referenced entry, whose counter is at least the referring entry's
   * counter.
   */
  readonly reference: EntryId
}> {}

/** Phase 2: an entry with two or more parents, a merge (6.3, check 3). */
export class MultipleParents extends Data.TaggedError(
  LedgerRefusalTag.enums.MultipleParents,
)<{
  /** The entry that names two or more parents. */
  readonly entry: EntryId
  /** All parents named by the entry, in canonical identifier order. */
  readonly parents: Arr.NonEmptyReadonlyArray<EntryId>
}> {}

/** Phase 2: no setup entry, and no identifier of unknown kind (F3). */
export class SetupMissing extends Data.TaggedError(
  LedgerRefusalTag.enums.SetupMissing,
) {}

/** Phase 2 found two or more roots. */
export class MultipleRoots extends Data.TaggedError(
  LedgerRefusalTag.enums.MultipleRoots,
)<{
  /**
   * All setup entries known to have no parents (design section 6.3, check 4).
   */
  readonly roots: Arr.NonEmptyReadonlyArray<EntryId>
}> {}

/** Phase 2: a setup with a parent (6.3, check 4). */
export class SetupNotRoot extends Data.TaggedError(
  LedgerRefusalTag.enums.SetupNotRoot,
)<{
  /** The setup entry that names at least one parent. */
  readonly entry: EntryId
}> {}

/** Phase 2: an entry other than a setup with no parent (6.3, check 4). */
export class MissingParent extends Data.TaggedError(
  LedgerRefusalTag.enums.MissingParent,
)<{
  /** The entry other than a setup that names no parent. */
  readonly entry: EntryId
}> {}

/** Phase 2: two or more entries written after one parent (6.3, 5). */
export class Fork extends Data.TaggedError(LedgerRefusalTag.enums.Fork)<{
  /** The parent shared by the fork's children. */
  readonly parent: EntryId
  /** The entries that name this parent, in identifier order. */
  readonly children: Arr.NonEmptyReadonlyArray<EntryId>
}> {}

/** A record whose requested position has no valid anchor. */
export class AnchorNotEvent extends Data.TaggedError(
  LedgerRefusalTag.enums.AnchorNotEvent,
)<{
  /** The proposed or existing record entry that cannot be placed. */
  readonly entry: EntryId;
  /**
   * The invalid anchor, which is neither setup nor record (phase 2, design
   * section 6.3), or the insert-before target with no predecessor in game
   * order.
   */
  readonly anchor: EntryId
}> {}

/** Phase 2: a target of a kind its act may not name (6.3, check 6). */
export class TargetKindMismatch extends Data.TaggedError(
  LedgerRefusalTag.enums.TargetKindMismatch,
)<{
  /** The correction or retraction with an invalid target kind. */
  readonly entry: EntryId;
  /** The target named by the act whose kind disallows it. */
  readonly target: EntryId
}> {}

/** Phase 3: a correction whose target was not in force (6.4). */
export class CorrectionOfRetracted extends Data.TaggedError(
  LedgerRefusalTag.enums.CorrectionOfRetracted,
)<{
  /** The correction written while its target was out of force. */
  readonly entry: EntryId;
  /** The entry named by the correction and out of force at that write. */
  readonly target: EntryId
}> {}

/** Phase 3: a replacement of another kind than its subject (6.4). */
export class ReplacementKindMismatch extends Data.TaggedError(
  LedgerRefusalTag.enums.ReplacementKindMismatch,
)<{
  /**
   * The correction that supplies content of a different kind than its subject.
   */
  readonly entry: EntryId;
  /** The entry named by the correction, which may be another correction. */
  readonly target: EntryId
}> {}

/** Phase 3: a retraction whose target was not in force (6.4). */
export class RetractionOfRetracted extends Data.TaggedError(
  LedgerRefusalTag.enums.RetractionOfRetracted,
)<{
  /** The retraction written while its target was out of force. */
  readonly entry: EntryId;
  /**
   * The entry the retraction names that was already out of force at that
   * write.
   */
  readonly target: EntryId
}> {}

/** Phase 3 found an undo targeting the wrong entry (design section 6.4). */
export class UndoNotLatest extends Data.TaggedError(
  LedgerRefusalTag.enums.UndoNotLatest,
)<{
  /** The retraction written as an undo. */
  readonly entry: EntryId
  /** The entry the undo actually targets. */
  readonly target: EntryId
  /**
   * The writing device's latest undoable act in force at that write, or none
   * if it had no candidate (design section 6.4).
   */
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
