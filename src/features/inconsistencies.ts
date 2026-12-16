/**
 * The refusals of the step (design section 8.6) that T04 can reach, each
 * a tagged error with the `EventRef` of the refused event, and
 * `IllegalLineup`, the refusal of `start`. The step returns them as
 * values and never throws them.
 */
import { Data, type Array as Arr } from "effect"
import type { Base, RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { IllegalLineupReason, Team } from "../domain/game.ts"
import type { EntryId } from "../domain/ledger.ts"
import type { KnownCount, PendingResult } from "../domain/pitch.ts"
import type { PlayerId } from "../domain/players.ts"
import type { BatterResult } from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"

/**
 * The tranches that will score what T04 refuses as not yet supported
 * (coordinator ruling 3). The refusal and this list go with T06.
 */
export const LaterTranches = { T05: "T05", T06: "T06" } as const

/** A later tranche. */
export type LaterTranche = (typeof LaterTranches)[keyof typeof LaterTranches]

/**
 * A setup lineup card that breaks a relation of design section 7.8: the
 * setup entry and the version in force, copied from the effective setup,
 * and the team and the first broken relation (design section 8.6).
 */
export class IllegalLineup extends Data.TaggedError("IllegalLineup")<{
  readonly setup: EntryId
  readonly version: EntryId
  readonly team: Team
  readonly reason: IllegalLineupReason
}> {}

/**
 * An event whose rules belong to a later tranche (coordinator ruling 3):
 * T04 never gives a wrong or partial state for it.
 */
export class NotYetSupported extends Data.TaggedError("NotYetSupported")<{
  readonly event: EventRef
  readonly tranche: LaterTranche
}> {}

/** The reserved event kind, batting out of turn (design section 7.1). */
export class BattingOutOfTurnNotSupported extends Data.TaggedError(
  "BattingOutOfTurnNotSupported",
)<{ readonly event: EventRef }> {}

/** A batter play whose asserted batter is not the expected one (8.4). */
export class AssertedBatterMismatch extends Data.TaggedError(
  "AssertedBatterMismatch",
)<{
  readonly event: EventRef
  readonly stated: PlayerId
  readonly expected: PlayerId
}> {}

/** A pitch or an observed count after the plate appearance ended (8.3). */
export class PitchAfterPlateAppearanceEnded extends Data.TaggedError(
  "PitchAfterPlateAppearanceEnded",
)<{ readonly event: EventRef; readonly pending: PendingResult }> {}

/** A batter result the pending result does not admit (8.3). */
export class PlayInconsistentWithPitch extends Data.TaggedError(
  "PlayInconsistentWithPitch",
)<{
  readonly event: EventRef
  readonly pending: PendingResult
  readonly result: BatterResult
}> {}

/** A walk on a seen count with fewer than four balls (8.3). */
export class WalkWithoutFourBalls extends Data.TaggedError(
  "WalkWithoutFourBalls",
)<{ readonly event: EventRef; readonly count: KnownCount }> {}

/** A strikeout on a seen count with fewer than three strikes (8.3). */
export class StrikeoutWithoutThreeStrikes extends Data.TaggedError(
  "StrikeoutWithoutThreeStrikes",
)<{ readonly event: EventRef; readonly count: KnownCount }> {}

/** An `onPitch` runner play with no pitch just before it (7.3). */
export class NoPitchForRunnerPlay extends Data.TaggedError(
  "NoPitchForRunnerPlay",
)<{ readonly event: EventRef }> {}

/** An outcome, stated or implied, for an empty base (8.6). */
export class RunnerNotOnBase extends Data.TaggedError("RunnerNotOnBase")<{
  readonly event: EventRef
  readonly origin: RunnerOrigin
}> {}

/**
 * Two parts of one play that imply the same runner, with no outcome
 * stated for him (coordinator ruling R1, item 5).
 */
export class ConflictingRunnerParts extends Data.TaggedError(
  "ConflictingRunnerParts",
)<{ readonly event: EventRef; readonly origin: RunnerOrigin }> {}

/** An outcome the play's award does not allow (7.7; ruling 4). */
export class OutcomeConflictsWithAward extends Data.TaggedError(
  "OutcomeConflictsWithAward",
)<{
  readonly event: EventRef
  readonly origin: RunnerOrigin
  readonly stated: Destination
  readonly awarded: Destination
}> {}

/** Two runners who end on one base, in the order of origins (8.6). */
export class RunnersOnOneBase extends Data.TaggedError("RunnersOnOneBase")<{
  readonly event: EventRef
  readonly base: Base
  readonly origins: Arr.NonEmptyReadonlyArray<RunnerOrigin>
}> {}

/** A runner who ends ahead of the runner who was ahead of him (8.6). */
export class RunnerPassed extends Data.TaggedError("RunnerPassed")<{
  readonly event: EventRef
  readonly origin: RunnerOrigin
  readonly passed: RunnerOrigin
}> {}

/** A play whose outs take the half past three: `outs` is the total (8.6). */
export class TooManyOuts extends Data.TaggedError("TooManyOuts")<{
  readonly event: EventRef
  readonly outs: number
}> {}

/** A refusal of the step: one of the inconsistencies above. */
export type Inconsistency =
  | NotYetSupported
  | BattingOutOfTurnNotSupported
  | AssertedBatterMismatch
  | PitchAfterPlateAppearanceEnded
  | PlayInconsistentWithPitch
  | WalkWithoutFourBalls
  | StrikeoutWithoutThreeStrikes
  | NoPitchForRunnerPlay
  | RunnerNotOnBase
  | ConflictingRunnerParts
  | OutcomeConflictsWithAward
  | RunnersOnOneBase
  | RunnerPassed
  | TooManyOuts
