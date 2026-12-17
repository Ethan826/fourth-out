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

/** A runner's reach event, or placement without an event (section 8.1). */
export type ReachedOn =
  | {
      readonly _tag: typeof ReachedOnTag.enums.ReachedOnPlay
      readonly event: EventRef
    }
  | { readonly _tag: typeof ReachedOnTag.enums.PlacedOnBase }

/**
 * A runner on a base (design section 8.1): the player; the event on
 * which he reached, if any; the pitcher and catcher at that play or
 * at the extra half's first field action if placed; and the pitcher a
 * `responsibilityOverride` charged with him, if any (design section 7.9).
 * All of it travels with him from base to base.
 */
export interface RunnerOnBase {
  readonly player: PlayerId
  readonly reachedOn: ReachedOn
  readonly pitcher: Option.Option<PlayerId>
  readonly catcher: Option.Option<PlayerId>
  readonly responsiblePitcher: Option.Option<PlayerId>
}

/**
 * A team's lineup in the state (design section 8.1): the batting order,
 * slot 1 first, nine players. Missing fielders are vacant. The DH slot and
 * dual-role starter record the starting card. The current run tracks
 * displacements and pitchers since its start (section 7.8). Slot history
 * and departures last the game, including the dual-role pitcher's ban.
 */
export interface TeamLineup {
  readonly slots: Arr.NonEmptyReadonlyArray<PlayerId>
  readonly fielders: Readonly<Record<FieldingPosition, Option.Option<PlayerId>>>
  readonly designatedHitterStatus: DesignatedHitterStatus
  readonly designatedHitterSlot: Option.Option<BattingSlot>
  readonly dualRoleStarter: Option.Option<PlayerId>
  readonly pitcherMayNotReturn: boolean
  readonly displaced: ReadonlyArray<PlayerId>
  readonly pitchersInRun: ReadonlyArray<PlayerId>
  readonly left: ReadonlyArray<PlayerId>
  readonly slotsHeld: Readonly<Record<string, number>>
}

/** A participant's entry count, possibly unknown (sections 8.1 and 13.5). */
export interface AppearanceEntry {
  readonly player: PlayerId
  readonly count: Count
}

/**
 * The open plate appearance (design sections 8.1, 8.3 and 8.4). `batter`
 * is the expected batter. `firstEvent` is the reference of its first
 * applied event, none until one is applied (coordinator ruling R1, item
 * 7). `count` starts known at 0-0. `pitchRecorded` says whether a pitch
 * other than a no-pitch has been recorded; until one is, the pitches are
 * unrecorded and no count check applies, even after an observed count
 * (design section 8.3; coordinator ruling R3, item F1). `pending` is the
 * pending result of the last known pitch.
 * `afterPitch` says whether the last event of the plate appearance that
 * records something on the field was a pitch other than a no-pitch,
 * which an `onPitch` runner play needs (coordinator ruling R1, item 3).
 * `mayRunOnThirdStrike` is some when a strikeout now would be on the
 * last pitch recorded, a no-pitch aside: a known third strike, or a pitch
 * that added a strike and left the count unknown, with no observed count
 * since (coordinator ruling R8, F2). It then says whether the batter
 * could have become a runner on it, as first base and the outs stood and
 * as the pitch was when it was thrown (OBR rule 5.05(a)(2); owner ruling
 * R3, point B). It is none before the first pitch.
 * `runnersAtPitch` is the player on each base when the last pitch was
 * thrown, from which a ground-rule double awards two bases (OBR rule
 * 5.06(b)(4)(F); coordinator ruling R6, F1). It is read only while
 * `pending` is `ballInPlay`, and is empty before the first pitch.
 */
export interface PlateAppearanceState {
  readonly batter: PlayerId
  readonly firstEvent: Option.Option<EventRef>
  readonly count: Count
  readonly pitchRecorded: boolean
  readonly pending: PendingResult
  readonly afterPitch: boolean
  readonly pitchers: ReadonlyArray<AppearanceEntry>
  readonly batters: ReadonlyArray<AppearanceEntry>
  readonly pitcherParticipated: boolean
  readonly batterParticipated: boolean
  readonly mayRunOnThirdStrike: Option.Option<boolean>
  readonly runnersAtPitch: Readonly<Record<Base, Option.Option<PlayerId>>>
}

/**
 * The state of a game at one point (design section 8.1). `inning` counts
 * from 1; `outs` is 0 to 2 while a half-inning is open; `score` and
 * `inningStartScore`, the score when the current inning's top half
 * began, count runs; `due` is each team's batting slot due next, 1 to 9.
 * The side at bat is the visitors in the top half and the home team in
 * the bottom. After the game ends, the last half and its outs (up to
 * three) and runners remain.
 */
export interface GameState {
  readonly status: GameStatus
  readonly inning: number
  readonly half: Half
  readonly outs: number
  readonly score: Readonly<Record<Team, number>>
  readonly inningStartScore: Readonly<Record<Team, number>>
  readonly bases: Readonly<Record<Base, Option.Option<RunnerOnBase>>>
  readonly lineups: Readonly<Record<Team, TeamLineup>>
  readonly due: Readonly<Record<Team, number>>
  readonly plateAppearance: PlateAppearanceState
}

/**
 * The step's success (design section 8.2): the next state, and the
 * resolution, some exactly for a batter play or a runner play.
 */
export interface Applied {
  readonly after: GameState
  readonly resolution: Option.Option<Resolution>
}
