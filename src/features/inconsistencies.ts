/**
 * The refusals of the step (design section 8.6) it can reach so far, each
 * a tagged error with the `EventRef` of the refused event, and
 * `IllegalLineup`, the refusal of `start`. The step returns them as
 * values and never throws them.
 */
import { Data, type Array as Arr } from "effect"
import type { Base, RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { IllegalLineupReason, Team } from "../domain/game.ts"
import type { EntryId } from "../domain/ledger.ts"
import type { LineupRefusal } from "../domain/lineup-refusals.ts"
import type { KnownCount, PendingResult } from "../domain/pitch.ts"
import type { PlayerId } from "../domain/players.ts"
import type { BatterResult, PlayMark } from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"

/**
 * The tranche that will score what the step refuses as not yet supported
 * (coordinator ruling 3). The refusal and this list go with T06.
 */
export const LaterTranches = { T06: "T06" } as const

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
 * the step never gives a wrong or partial state for it.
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

/**
 * A balk in a batter play's `alongside` (task ruling 7): under OBR rule
 * 6.02(a) either the balk is enforced and there is no batter play, or
 * play goes on without regard to the balk.
 */
export class BalkAlongsideBatterPlay extends Data.TaggedError(
  "BalkAlongsideBatterPlay",
)<{ readonly event: EventRef }> {}

/**
 * A stated outcome for the batter on a foul-fly error, which leaves him
 * at the plate with his count (task rulings 1 and 7).
 */
export class BatterStillAtBat extends Data.TaggedError("BatterStillAtBat")<{
  readonly event: EventRef
}> {}

/**
 * A strikeout whose stated outcome says the batter became a runner when
 * he could not (OBR rule 5.05(a)(2); owner ruling R3, point B): first
 * base was occupied with fewer than two out, or the third strike was a
 * foul bunt or a foul tip.
 */
export class BatterMayNotRun extends Data.TaggedError("BatterMayNotRun")<{
  readonly event: EventRef
}> {}

/**
 * `forceRemovedAtOut` on a runner not forced at the start of the play,
 * or on the batter's out anywhere but first (design section 7.6). On a
 * strikeout the flag at first says the batter became a runner (owner
 * ruling R3, point A).
 */
export class ForceRemovedInvalid extends Data.TaggedError(
  "ForceRemovedInvalid",
)<{ readonly event: EventRef; readonly origin: RunnerOrigin }> {}

/**
 * The outs and crossings of a play with no `order`, when the play makes
 * the third out with a crossing or states an order for another outcome
 * (design section 7.6; coordinator ruling R1, item 3).
 */
export class PlayOrderMissing extends Data.TaggedError("PlayOrderMissing")<{
  readonly event: EventRef
  readonly origins: Arr.NonEmptyReadonlyArray<RunnerOrigin>
}> {}

/**
 * The outcomes whose `order` is repeated or above the number of the
 * play's outs and crossings (design section 7.6; ruling R1, item 2).
 */
export class PlayOrderInvalid extends Data.TaggedError("PlayOrderInvalid")<{
  readonly event: EventRef
  readonly origins: Arr.NonEmptyReadonlyArray<RunnerOrigin>
}> {}

/**
 * A play mark its outs do not bear out, with the play's number of outs
 * (design section 7.6; task ruling 6).
 */
export class MarkInconsistentWithOuts extends Data.TaggedError(
  "MarkInconsistentWithOuts",
)<{
  readonly event: EventRef
  readonly mark: PlayMark
  readonly outs: number
}> {}

/** A refusal of the step: one of the inconsistencies above. */
export type Inconsistency =
  | LineupRefusal
  | NotYetSupported
  | BattingOutOfTurnNotSupported
  | BalkAlongsideBatterPlay
  | BatterStillAtBat
  | BatterMayNotRun
  | ForceRemovedInvalid
  | PlayOrderMissing
  | PlayOrderInvalid
  | MarkInconsistentWithOuts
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
