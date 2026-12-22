/**
 * The refusals of the step (design section 8.6) it can reach so far, each
 * a tagged error with the `EventRef` of the refused event, and
 * `IllegalLineup`, the refusal of `start`. The step returns them as
 * values and never throws them.
 */
import { Data, type Array as Arr } from "effect"
import type { Base, RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type {
  CallBeforePlay, CalledGameTied, CalledWithVisitorsLeadUnanswered,
  EventAfterGameEnded, GameNotYetOfficial, PlacedRunnerNotAllowed,
} from "../domain/ending-refusals.ts"
import type { IllegalLineupReason, Team } from "../domain/game.ts"
import type { EntryId } from "../domain/ledger.ts"
import type { LineupRefusal } from "../domain/lineup-refusals.ts"
import type { KnownCount, PendingResult } from "../domain/pitch.ts"
import type { PlayerId } from "../domain/players.ts"
import type { BatterResult, PlayMark } from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"
import type { DivergenceNotNeeded } from "./divergence.ts"

/** A starting lineup card that breaks a relation of design section 7.8. */
export class IllegalLineup extends Data.TaggedError("IllegalLineup")<{
  /** The original setup entry, copied from the effective setup. */
  readonly setup: EntryId
  /** The setup version in force, copied from the effective setup. */
  readonly version: EntryId
  /** The team whose starting lineup fails validation. */
  readonly team: Team
  /** The first lineup relation broken by that team (design section 8.6). */
  readonly reason: IllegalLineupReason
}> {}

/** The reserved event kind, batting out of turn (design section 7.1). */
export class BattingOutOfTurnNotSupported extends Data.TaggedError(
  "BattingOutOfTurnNotSupported",
)<{
  /** The recorded batting-order adjustment the step could not apply. */
  readonly event: EventRef
}> {}

/** A batter play whose asserted batter is not the expected one (8.4). */
export class AssertedBatterMismatch extends Data.TaggedError(
  "AssertedBatterMismatch",
)<{
  /** The batter play that names a different batter than the lineup expects. */
  readonly event: EventRef
  /** The batter identified by the scorer on the play. */
  readonly stated: PlayerId
  /** The batter due from the lineup before the play. */
  readonly expected: PlayerId
}> {}

/** A pitch or an observed count after the plate appearance ended (8.3). */
export class PitchAfterPlateAppearanceEnded extends Data.TaggedError(
  "PitchAfterPlateAppearanceEnded",
)<{
  /** The refused pitch or observed count. */
  readonly event: EventRef;
  /** The result already pending from the pitch that ended the appearance. */
  readonly pending: PendingResult
}> {}

/** A batter result the pending result does not admit (8.3). */
export class PlayInconsistentWithPitch extends Data.TaggedError(
  "PlayInconsistentWithPitch",
)<{
  /** The batter play that disagrees with the pending result. */
  readonly event: EventRef
  /** The pending result from the pitch before this play. */
  readonly pending: PendingResult
  /** The batter result stated by the rejected play. */
  readonly result: BatterResult
}> {}

/** A walk on a seen count with fewer than four balls (8.3). */
export class WalkWithoutFourBalls extends Data.TaggedError(
  "WalkWithoutFourBalls",
)<{
  /** The batter play that records the walk prematurely. */
  readonly event: EventRef;
  /** The known count before the walk, with fewer than four balls. */
  readonly count: KnownCount
}> {}

/** A strikeout on a seen count with fewer than three strikes (8.3). */
export class StrikeoutWithoutThreeStrikes extends Data.TaggedError(
  "StrikeoutWithoutThreeStrikes",
)<{
  /** The batter play that records the strikeout prematurely. */
  readonly event: EventRef;
  /** The known count before the strikeout, with fewer than three strikes. */
  readonly count: KnownCount
}> {}

/** An on-pitch runner play with no eligible preceding pitch (section 7.3). */
export class NoPitchForRunnerPlay extends Data.TaggedError(
  "NoPitchForRunnerPlay",
)<{
  /** The runner play whose stated timing requires a preceding pitch. */
  readonly event: EventRef
}> {}

/** A play or responsibility override that needs a runner on a vacant base. */
export class RunnerNotOnBase extends Data.TaggedError("RunnerNotOnBase")<{
  /** The play or responsibility override that requires the missing runner. */
  readonly event: EventRef
  /**
   * The vacant base required by the outcome, play part or override (design
   * section 8.6).
   */
  readonly origin: RunnerOrigin
}> {}

/**
 * Two parts of one play that imply the same runner, with no outcome
 * stated for him (coordinator ruling R1, item 5).
 */
export class ConflictingRunnerParts extends Data.TaggedError(
  "ConflictingRunnerParts",
)<{
  /** The play that supplies conflicting runner-play parts. */
  readonly event: EventRef;
  /**
   * The starting base of the runner implicated by multiple parts without a
   * stated outcome.
   */
  readonly origin: RunnerOrigin
}> {}

/** An outcome the play's award does not allow (7.7; ruling 4). */
export class OutcomeConflictsWithAward extends Data.TaggedError(
  "OutcomeConflictsWithAward",
)<{
  /** The play whose claimed destination conflicts with an award. */
  readonly event: EventRef
  /**
   * The starting origin of the runner whose claim conflicts with the award.
   */
  readonly origin: RunnerOrigin
  /** The destination claimed by a stated outcome or implied by a play part. */
  readonly stated: Destination
  /** The destination granted by the applicable award. */
  readonly awarded: Destination
}> {}

/** A play that leaves multiple runners on the same base. */
export class RunnersOnOneBase extends Data.TaggedError("RunnersOnOneBase")<{
  /** The play that would leave multiple runners on one base. */
  readonly event: EventRef
  /** The base on which the runners would finish together. */
  readonly base: Base
  /**
   * The starting origins of all runners who would finish there, in origin
   * order (design section 8.6).
   */
  readonly origins: Arr.NonEmptyReadonlyArray<RunnerOrigin>
}> {}

/** A runner who ends ahead of the runner who was ahead of him (8.6). */
export class RunnerPassed extends Data.TaggedError("RunnerPassed")<{
  /**
   * The play whose outcomes or scoring order place a runner ahead of a
   * preceding runner.
   */
  readonly event: EventRef
  /** The starting origin of the runner who would pass another runner. */
  readonly origin: RunnerOrigin
  /** The starting origin of the preceding runner who would be passed. */
  readonly passed: RunnerOrigin
}> {}

/** A play that would take the half-inning past three outs. */
export class TooManyOuts extends Data.TaggedError("TooManyOuts")<{
  /** The play that would bring the half-inning past three outs. */
  readonly event: EventRef
  /**
   * The total outs in the half-inning after including the play (design section
   * 8.6).
   */
  readonly outs: number
}> {}

/**
 * A balk in a batter play's `alongside` (task ruling 7): under OBR rule
 * 6.02(a) either the balk is enforced and there is no batter play, or
 * play goes on without regard to the balk.
 */
export class BalkAlongsideBatterPlay extends Data.TaggedError(
  "BalkAlongsideBatterPlay",
)<{
  /** The batter play that also lists a balk. */
  readonly event: EventRef
}> {}

/**
 * A stated outcome for the batter on a foul-fly error, which leaves him
 * at the plate with his count (task rulings 1 and 7).
 */
export class BatterStillAtBat extends Data.TaggedError("BatterStillAtBat")<{
  /**
   * The foul-fly error that incorrectly supplies an outcome for the batter.
   */
  readonly event: EventRef
}> {}

/**
 * A strikeout that makes the batter a runner when the rules bar it (OBR
 * rule 5.05(a)(2) and owner ruling R3, point B).
 */
export class BatterMayNotRun extends Data.TaggedError("BatterMayNotRun")<{
  /**
   * The strikeout on which the stated outcome requires the batter to run
   * despite first base being occupied with fewer than two outs, or despite a
   * recorded third strike that was a foul bunt, foul tip or automatic strike
   * (coordinator ruling R6, F2).
   */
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
)<{
  /** The play that states an invalid removal of a force. */
  readonly event: EventRef;
  /** The starting origin of the runner whose out carries the invalid flag. */
  readonly origin: RunnerOrigin
}> {}

/** A play that lacks required ordering information. */
export class PlayOrderMissing extends Data.TaggedError("PlayOrderMissing")<{
  /** The play requiring an order for every out and crossing of the plate. */
  readonly event: EventRef
  /**
   * The origins of outs and crossings that omit their order when the third out
   * coincides with a crossing or any moment states an order (design section
   * 7.6; coordinator ruling R1, item 3).
   */
  readonly origins: Arr.NonEmptyReadonlyArray<RunnerOrigin>
}> {}

/** A play whose stated order is invalid. */
export class PlayOrderInvalid extends Data.TaggedError("PlayOrderInvalid")<{
  /** The play with a repeated or out-of-range order. */
  readonly event: EventRef
  /**
   * The origins whose order is repeated or exceeds the number of outs and
   * crossings in the play (design section 7.6; ruling R1, item 2).
   */
  readonly origins: Arr.NonEmptyReadonlyArray<RunnerOrigin>
}> {}

/** A play whose outs do not support a stated mark. */
export class MarkInconsistentWithOuts extends Data.TaggedError(
  "MarkInconsistentWithOuts",
)<{
  /** The play whose mark is incompatible with its outs. */
  readonly event: EventRef
  /** The stated mark that the play's outs cannot support. */
  readonly mark: PlayMark
  /**
   * The number of outs made on the play (design section 7.6; task ruling 6).
   */
  readonly outs: number
}> {}

/** A refusal of the step: one of the inconsistencies above. */
export type Inconsistency =
  | LineupRefusal
  | CallBeforePlay
  | CalledGameTied
  | CalledWithVisitorsLeadUnanswered
  | EventAfterGameEnded
  | GameNotYetOfficial
  | PlacedRunnerNotAllowed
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
  | DivergenceNotNeeded
