import { Data, type Option } from "effect"
import type { DesignatedHitterStatus } from "./designated-hitter.ts"
import type { EventRef } from "./effective.ts"
import type { BattingSlot, IllegalLineupReason, Team } from "./game.ts"
import type { PendingResult } from "./pitch.ts"
import type { PlayerId } from "./players.ts"
import type { FieldingPosition, SubstitutionRoleTag } from "./positions.ts"

/** The section 8.6 location of a refusal about one team's lineup. */
interface TeamEvent {
  readonly event: EventRef
  readonly team: Team
}

/** The section 8.6 location and player of a substitution refusal. */
interface PlayerEvent extends TeamEvent {
  readonly player: PlayerId
}

/** A substitution with a batter play still owed (OBR rule 5.10(a)). */
export class SubstitutionBeforePlay extends Data.TaggedError(
  "SubstitutionBeforePlay",
)<{
  /** The substitution that was attempted while play was owed. */
  readonly event: EventRef;
  /** The pending result that must be resolved before substituting. */
  readonly pending: PendingResult
}> {}

/** A role for the other side in the section 7.8 substitution record. */
export class RoleNotForSide extends Data.TaggedError("RoleNotForSide")<
  TeamEvent & {
    /** The role the substitution requested for the wrong side. */
    readonly role: SubstitutionRoleTag
  }
> {}

/** A player already removed from the game (OBR rule 5.10(d)). */
export class ReentryNotAllowed extends Data.TaggedError("ReentryNotAllowed")<
  PlayerEvent
> {}

/**
 * A DH assignment to a current or earlier pitcher in the open run
 * (OBR rule 5.11(b), T06a R10).
 */
export class PitcherAsDesignatedHitterAfterStart extends Data.TaggedError(
  "PitcherAsDesignatedHitterAfterStart",
)<PlayerEvent> {}

/** An assignment outside the active DH slot (OBR rules 5.11(a)(3), (7)). */
export class DesignatedHitterRoleNotAvailable extends Data.TaggedError(
  "DesignatedHitterRoleNotAvailable",
)<PlayerEvent & {
  /**
   * The slot to which the substitution tried to assign the designated hitter.
   */
  readonly slot: BattingSlot
  /**
   * Whether the designated hitter rule was active, unused or ended at the
   * substitution.
   */
  readonly status: DesignatedHitterStatus
}> {}

/** The dual-role starter replaced as pitcher (OBR rule 5.11(b)). */
export class PitcherMayNotReturn extends Data.TaggedError(
  "PitcherMayNotReturn",
)<PlayerEvent> {}

/** An assignment that violates the player's slot history (OBR 5.10(a)). */
export class BattingSlotChanged extends Data.TaggedError("BattingSlotChanged")<
  PlayerEvent & {
    /** The batting slot the player has already held, from 1 to 9. */
    readonly held: number
    /**
     * The slot requested by the substitution, or none if it requested no slot.
     */
    readonly named: Option.Option<BattingSlot>
  }
> {}

/** The current pitcher may pinch only for the DH (OBR rule 5.11(a)(10)). */
export class PitcherMayPinchOnlyForDesignatedHitter extends Data.TaggedError(
  "PitcherMayPinchOnlyForDesignatedHitter",
)<PlayerEvent & {
  /** The non-DH slot for which the pitcher tried to pinch. */
  readonly slot: BattingSlot
}> {}

/** The named slot lacks a different due batter or on-base runner (7.8). */
export class NobodyToPinchFor extends Data.TaggedError("NobodyToPinchFor")<
  PlayerEvent & {
    /**
     * The slot named by the pinch substitution that lacked a different due
     * batter or on-base runner.
     */
    readonly slot: BattingSlot
  }
> {}

/** A defense with vacancies at a pitch or play (design section 7.8). */
export class DefenseIncomplete extends Data.TaggedError("DefenseIncomplete")<
  TeamEvent & {
    /**
     * The vacant fielding positions in scorekeeping order at the pitch or play
     * (design section 7.8).
     */
    readonly positions: ReadonlyArray<FieldingPosition>
  }
> {}

/** A complete defense whose lineup breaks a section 7.8 relation. */
export class LineupInconsistent extends Data.TaggedError("LineupInconsistent")<
  TeamEvent & {
    /**
     * The first lineup relation that fails despite the defense being complete.
     */
    readonly reason: IllegalLineupReason
  }
> {}

/** Lineup and substitution refusals at an event (section 8.6). */
export type LineupRefusal =
  | SubstitutionBeforePlay
  | RoleNotForSide
  | ReentryNotAllowed
  | PitcherAsDesignatedHitterAfterStart
  | DesignatedHitterRoleNotAvailable
  | PitcherMayNotReturn
  | BattingSlotChanged
  | PitcherMayPinchOnlyForDesignatedHitter
  | NobodyToPinchFor
  | DefenseIncomplete
  | LineupInconsistent
