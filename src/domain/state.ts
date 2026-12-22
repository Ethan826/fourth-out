/**
 * The state of a game, derived by replay and never stored (design section
 * 8.1), and what the step returns when it applies an event (design
 * section 8.2).
 */
import { Schema, type Array as Arr, type Option } from "effect"
import type { Base } from "./bases.ts"
import type { DesignatedHitterStatus } from "./designated-hitter.ts"
import type { EventRef } from "./effective.ts"
import type { GameStatus } from "./game-status.ts"
import type { BattingSlot, Half, Team } from "./game.ts"
import type { Count, PendingResult } from "./pitch.ts"
import type { PlayerId } from "./players.ts"
import type { FieldingPosition } from "./positions.ts"
import type { Resolution } from "./resolution.ts"

/** How a runner came to be on base (section 8.1, OBR rule 7.01(b)(2)). */
export const ReachedOnTag = Schema.Enum({
  ReachedOnPlay: "reachedOnPlay",
  PlacedOnBase: "placedOnBase",
})

/** How a runner came to be on base (design section 8.1). */
export type ReachedOn =
  | {
      readonly _tag: typeof ReachedOnTag.enums.ReachedOnPlay
      /** The play on which the original runner reached base as the batter. */
      readonly event: EventRef
    }
  | { readonly _tag: typeof ReachedOnTag.enums.PlacedOnBase }

/**
 * A runner's record on base (design section 8.1). It travels with the runner
 * from base to base.
 */
export interface RunnerOnBase {
  /** The player currently occupying the base. */
  readonly player: PlayerId
  /**
   * How the original runner reached base, by play or placement. A pinch
   * runner inherits this record.
   */
  readonly reachedOn: ReachedOn
  /**
   * The pitcher on the reach play or the extra half's first field action for a
   * placed runner. None until that first action for a placed runner.
   */
  readonly pitcher: Option.Option<PlayerId>
  /**
   * The catcher on the reach play or the extra half's first field action for a
   * placed runner. None until that first action for a placed runner.
   */
  readonly catcher: Option.Option<PlayerId>
  /**
   * The pitcher charged by a responsibility override, or none if the scorer
   * has made no override (design section 7.9).
   */
  readonly responsiblePitcher: Option.Option<PlayerId>
}

/** A team's lineup in the derived state (design sections 7.8 and 8.1). */
export interface TeamLineup {
  /** The nine players in batting order, starting with slot 1. */
  readonly slots: Arr.NonEmptyReadonlyArray<PlayerId>
  /** The current player at each fielding position, or none where vacant. */
  readonly fielders: Readonly<Record<FieldingPosition, Option.Option<PlayerId>>>
  /**
   * Whether the team started without a designated hitter, still uses one, or
   * has lost the role.
   */
  readonly designatedHitterStatus: DesignatedHitterStatus
  /**
   * The starting designated hitter's slot, or none if the card has no
   * designated hitter. A DH ending does not erase the starting slot.
   */
  readonly designatedHitterSlot: Option.Option<BattingSlot>
  /**
   * The starting pitcher who was also the designated hitter, or none if those
   * roles were separate or no DH was used.
   */
  readonly dualRoleStarter: Option.Option<PlayerId>
  /**
   * Whether the dual-role starter is barred from returning to pitch for the
   * rest of the game.
   */
  readonly pitcherMayNotReturn: boolean
  /**
   * Players displaced from a slot or position in the current substitution run
   * (design section 7.8). Empty after the next field action closes the run.
   */
  readonly displaced: ReadonlyArray<PlayerId>
  /**
   * Pitchers present before or after a substitution in the open run (design
   * section 7.8). Empty when the run closes.
   */
  readonly pitchersInRun: ReadonlyArray<PlayerId>
  /**
   * Players who had neither a slot nor a position when their displacement was
   * finalized. They stay out for the rest of the game.
   */
  readonly left: ReadonlyArray<PlayerId>
  /**
   * The batting slot ever held by each player, from 1 to 9. A player who never
   * held a slot has no entry.
   */
  readonly slotsHeld: Readonly<Record<string, number>>
}

/**
 * One participation stint in a plate appearance (design sections 8.1 and
 * 13.5).
 */
export interface AppearanceEntry {
  /** The pitcher or batter who entered this plate appearance. */
  readonly player: PlayerId
  /**
   * The count when the participant entered, or none when it was unknown
   * (design sections 8.1 and 13.5).
   */
  readonly count: Count
}

/** The open plate appearance (design sections 8.1, 8.3 and 8.4). */
export interface PlateAppearanceState {
  /** The expected batter in the current batting slot. */
  readonly batter: PlayerId
  /**
   * The first applied event recorded in this appearance, or none until one
   * is recorded (coordinator ruling R1, item 7). A game call and a comment
   * after the game leave this as it was.
   */
  readonly firstEvent: Option.Option<EventRef>
  /**
   * The count, known at 0-0 when the appearance opens and none when unknown.
   */
  readonly count: Count
  /**
   * Whether any pitch other than a no-pitch was recorded. Until then pitches
   * are unrecorded and no count check applies, even after an observed count
   * (design section 8.3 and coordinator ruling R3, item F1).
   */
  readonly pitchRecorded: boolean
  /**
   * The batting result owed after the last known pitch, or open when none is
   * pending.
   */
  readonly pending: PendingResult
  /**
   * Whether a recorded pitch is still the preceding pitch for an on-pitch
   * runner play (coordinator ruling R1, item 3). A no-pitch, pickoff throw,
   * play or substitution clears the flag. An observed count, comment,
   * responsibility override or placed runner selection preserves it.
   */
  readonly afterPitch: boolean
  /**
   * Pitching stints in entry order with their counts. A pitcher replaced
   * before participating is dropped. Empty if there is no current pitcher and
   * no earlier pitcher took part.
   */
  readonly pitchers: ReadonlyArray<AppearanceEntry>
  /**
   * Batting stints in entry order with their counts. A batter replaced before
   * participating is dropped.
   */
  readonly batters: ReadonlyArray<AppearanceEntry>
  /**
   * Whether the current pitcher has participated since entering. A successful
   * pitch, pickoff throw or play sets this, including a no-pitch event.
   */
  readonly pitcherParticipated: boolean
  /**
   * Whether the current batter has participated since entering. A successful
   * pitch, pickoff throw or play sets this, including a no-pitch event.
   */
  readonly batterParticipated: boolean
  /**
   * Whether the batter could run on the last pitch, given its outcome, the
   * outs and first-base occupancy when it was thrown (OBR rule 5.05(a)(2) and
   * owner ruling R3, point B). Set for a known third strike or a pitch that
   * added a strike and left the count unknown (coordinator ruling R8, F2).
   * None before the first pitch, after an observed count or foul-fly error, or
   * when the last pitch could not be strike three. A no-pitch preserves it,
   * except a no-pitch marked as a missed count, which clears it with the
   * count it supersedes (T06g).
   */
  readonly mayRunOnThirdStrike: Option.Option<boolean>
  /**
   * The player on each base at the last pitch, none for a vacant base and
   * all none before the first pitch. A no-pitch preserves this snapshot.
   * With a ball in play pending, a ground-rule double awards two bases from
   * the runner's base at the pitch, or from the current base if the runner
   * was absent. The award never moves the runner backward (OBR rule
   * 5.06(b)(4)(F) and coordinator ruling R6, F1).
   */
  readonly runnersAtPitch: Readonly<Record<Base, Option.Option<PlayerId>>>
}

/** The state of a game at one point in replay (design section 8.1). */
export interface GameState {
  /**
   * Whether play is in progress or the game has ended, with its ending reason.
   */
  readonly status: GameStatus
  /** The current inning number, starting at 1. */
  readonly inning: number
  /**
   * The current half-inning. The visitors bat in the top half and the home
   * team bats in the bottom half. The last half remains after the game ends.
   */
  readonly half: Half
  /**
   * The outs in this half, from 0 to 2 while open and up to 3 when the game
   * ends.
   */
  readonly outs: number
  /** Each team's runs scored through this point. */
  readonly score: Readonly<Record<Team, number>>
  /** Each team's runs when the top half of the current inning began. */
  readonly inningStartScore: Readonly<Record<Team, number>>
  /**
   * The runner on each base, or none if vacant. The last runners remain after
   * the game ends.
   */
  readonly bases: Readonly<Record<Base, Option.Option<RunnerOnBase>>>
  /**
   * The current batting and fielding assignments and lineup history for each
   * team.
   */
  readonly lineups: Readonly<Record<Team, TeamLineup>>
  /** Each team's batting slot due next, from 1 to 9. */
  readonly due: Readonly<Record<Team, number>>
  /** The appearance tracked for the due batter, even in the final state. */
  readonly plateAppearance: PlateAppearanceState
}

/** The result of applying an event (design section 8.2). */
export interface Applied {
  /** The next game state after applying the event. */
  readonly after: GameState
  /**
   * The scoring resolution for a batter or runner play, or none for other
   * events.
   */
  readonly resolution: Option.Option<Resolution>
}
