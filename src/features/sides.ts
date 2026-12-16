/**
 * Who bats, who fields, and who is due (design sections 8.1 and 8.4),
 * and the open plate appearance as it starts.
 */
import { Array as Arr, Option } from "effect"
import { Bases } from "../domain/bases.ts"
import {
  Halves,
  Teams,
  type GameSetup,
  type Half,
  type Lineup,
  type Team,
} from "../domain/game.ts"
import type { PlayerId } from "../domain/players.ts"
import {
  FieldingPositions,
  type FieldingPosition,
} from "../domain/positions.ts"
import type {
  GameState,
  PlateAppearanceState,
  TeamLineup,
} from "../domain/state.ts"
import { PendingResults } from "../domain/pitch.ts"
import { startingCount } from "./count.ts"

/** The side at bat: the visitors in the top half, home in the bottom. */
export const battingTeam = (half: Half): Team =>
  half === Halves.Top ? Teams.VisitingTeam : Teams.HomeTeam

/** The side in the field: the other one. */
export const fieldingTeam = (half: Half): Team =>
  half === Halves.Top ? Teams.HomeTeam : Teams.VisitingTeam

/**
 * The player in a batting slot, 1 to 9, read by rotating the order so
 * that the slot comes first; a slot past nine wraps around.
 */
export const batterIn = (lineup: TeamLineup, slot: number): PlayerId =>
  Arr.headNonEmpty(Arr.rotate(lineup.slots, 1 - slot))

/** The slot after `slot`: the order wraps from nine to one (8.4). */
export const slotAfter = (lineup: TeamLineup, slot: number): number =>
  (slot % Arr.length(lineup.slots)) + 1

/**
 * A plate appearance as it opens (design sections 8.3 and 8.4): the
 * batter due, no event yet, a count of 0-0, no pitch recorded, the
 * pending result `open`, no pitch before, no third strike to run on, and
 * no runner at a pitch.
 */
export const openingPlateAppearance = (
  batter: PlayerId,
): PlateAppearanceState => ({
  batter,
  firstEvent: Option.none(),
  count: startingCount,
  pitchRecorded: false,
  pending: PendingResults.Open,
  afterPitch: false,
  mayRunOnThirdStrike: Option.none(),
  runnersAtPitch: {
    [Bases.First]: Option.none(),
    [Bases.Second]: Option.none(),
    [Bases.Third]: Option.none(),
  },
})

/**
 * The plate appearance of the batting team's due batter in a state whose
 * half, lineups and due slots are already set.
 */
export const plateAppearanceDue = (
  state: Pick<GameState, "half" | "lineups" | "due">,
): PlateAppearanceState => {
  const team = battingTeam(state.half)
  return openingPlateAppearance(batterIn(state.lineups[team], state.due[team]))
}

/**
 * The state before any event (design sections 8.1 and 8.2): the top of
 * the first, no outs, no score, bases empty, each team's first slot due,
 * and the visitors' leadoff batter at the plate.
 */
export const initialState = (setup: GameSetup): GameState => {
  const noRuns = { [Teams.VisitingTeam]: 0, [Teams.HomeTeam]: 0 }
  const state: Omit<GameState, "plateAppearance"> = {
    inning: 1,
    half: Halves.Top,
    outs: 0,
    score: noRuns,
    inningStartScore: noRuns,
    bases: {
      [Bases.First]: Option.none(),
      [Bases.Second]: Option.none(),
      [Bases.Third]: Option.none(),
    },
    lineups: {
      [Teams.VisitingTeam]: lineupOf(setup.lineups[Teams.VisitingTeam]),
      [Teams.HomeTeam]: lineupOf(setup.lineups[Teams.HomeTeam]),
    },
    due: { [Teams.VisitingTeam]: 1, [Teams.HomeTeam]: 1 },
  }
  return { ...state, plateAppearance: plateAppearanceDue(state) }
}

/** The fielding team's pitcher and catcher, who go with a new runner. */
export const batteryOf = (state: GameState) => {
  const fielders = state.lineups[fieldingTeam(state.half)].fielders
  return {
    pitcher: fielders[FieldingPositions.Pitcher],
    catcher: fielders[FieldingPositions.Catcher],
  }
}

/**
 * A lineup card as the state holds it: identifiers only (claim V2). The
 * fielders are read at the nine declared positions, so an undeclared key
 * on the card is ignored (coordinator ruling R6).
 */
const lineupOf = (card: Lineup): TeamLineup => ({
  slots: Arr.map(card.slots, (player) => player.id),
  fielders: fielderIdsOf(card.fielders),
})

/** The identifier of the player at each of the nine positions. */
const fielderIdsOf = (
  fielders: Lineup["fielders"],
): TeamLineup["fielders"] => {
  const idAt = (position: FieldingPosition) => fielders[position].id
  return {
    [FieldingPositions.Pitcher]: idAt(FieldingPositions.Pitcher),
    [FieldingPositions.Catcher]: idAt(FieldingPositions.Catcher),
    [FieldingPositions.FirstBase]: idAt(FieldingPositions.FirstBase),
    [FieldingPositions.SecondBase]: idAt(FieldingPositions.SecondBase),
    [FieldingPositions.ThirdBase]: idAt(FieldingPositions.ThirdBase),
    [FieldingPositions.Shortstop]: idAt(FieldingPositions.Shortstop),
    [FieldingPositions.LeftField]: idAt(FieldingPositions.LeftField),
    [FieldingPositions.CenterField]: idAt(FieldingPositions.CenterField),
    [FieldingPositions.RightField]: idAt(FieldingPositions.RightField),
  }
}
