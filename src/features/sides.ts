/**
 * Who bats, who fields, and who is due (design sections 8.1 and 8.4),
 * and the open plate appearance as it starts.
 */
import { Array as Arr, Option, Record as Rec } from "effect"
import { Base } from "../domain/bases.ts"
import { DesignatedHitterStatus } from "../domain/designated-hitter.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import {
  Half,
  Team,
  type GameSetup,
  type Lineup,
} from "../domain/game.ts"
import type { PlayerId } from "../domain/players.ts"
import {
  FieldingPosition,
} from "../domain/positions.ts"
import type {
  GameState,
  PlateAppearanceState,
  TeamLineup,
} from "../domain/state.ts"
import { PendingResult } from "../domain/pitch.ts"
import { startingCount } from "./count.ts"

/** The side at bat: the visitors in the top half, home in the bottom. */
export const battingTeam = (half: Half): Team =>
  half === Half.enums.Top ? Team.enums.VisitingTeam : Team.enums.HomeTeam

/** The side in the field: the other one. */
export const fieldingTeam = (half: Half): Team =>
  half === Half.enums.Top ? Team.enums.HomeTeam : Team.enums.VisitingTeam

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
  pitcher: Option.Option<PlayerId>,
): PlateAppearanceState => ({
  batter,
  firstEvent: Option.none(),
  count: startingCount,
  pitchRecorded: false,
  pending: PendingResult.enums.Open,
  afterPitch: false,
  pitchers: Arr.map(Option.toArray(pitcher), startingEntry),
  batters: [startingEntry(batter)],
  pitcherParticipated: false,
  batterParticipated: false,
  mayRunOnThirdStrike: Option.none(),
  runnersAtPitch: {
    [Base.enums.First]: Option.none(),
    [Base.enums.Second]: Option.none(),
    [Base.enums.Third]: Option.none(),
  },
})

const startingEntry = (player: PlayerId) => ({ player, count: startingCount })

/**
 * The plate appearance of the batting team's due batter in a state whose
 * half, lineups and due slots are already set.
 */
export const plateAppearanceDue = (
  state: Pick<GameState, "half" | "lineups" | "due">,
): PlateAppearanceState => {
  const team = battingTeam(state.half)
  const defense = state.lineups[fieldingTeam(state.half)]
  return openingPlateAppearance(
    batterIn(state.lineups[team], state.due[team]),
    pitcherOf(defense),
  )
}

/**
 * The state before any event (design sections 8.1 and 8.2): the top of
 * the first, no outs, no score, bases empty, each team's first slot due,
 * and the visitors' leadoff batter at the plate.
 */
export const initialState = (setup: GameSetup): GameState => {
  const noRuns = { [Team.enums.VisitingTeam]: 0, [Team.enums.HomeTeam]: 0 }
  const state: Omit<GameState, "plateAppearance"> = {
    status: { _tag: GameStatusTag.enums.InProgress },
    inning: 1,
    half: Half.enums.Top,
    outs: 0,
    score: noRuns,
    inningStartScore: noRuns,
    bases: {
      [Base.enums.First]: Option.none(),
      [Base.enums.Second]: Option.none(),
      [Base.enums.Third]: Option.none(),
    },
    lineups: {
      [Team.enums.VisitingTeam]: lineupOf(
        setup.lineups[Team.enums.VisitingTeam],
      ),
      [Team.enums.HomeTeam]: lineupOf(setup.lineups[Team.enums.HomeTeam]),
    },
    due: { [Team.enums.VisitingTeam]: 1, [Team.enums.HomeTeam]: 1 },
  }
  return { ...state, plateAppearance: plateAppearanceDue(state) }
}

/** The player at a position, if filled (design section 7.8). */
export const fielderAt = (
  lineup: TeamLineup, position: FieldingPosition,
): Option.Option<PlayerId> => lineup.fielders[position]

/** The pitcher at this point, if the mound is occupied (section 7.8). */
export const pitcherOf = (lineup: TeamLineup): Option.Option<PlayerId> =>
  fielderAt(lineup, FieldingPosition.enums.Pitcher)

/**
 * A lineup card as the state holds it: identifiers only (claim V2). The
 * fielders are read at the nine declared positions, so an undeclared key
 * on the card is ignored (coordinator ruling R6).
 */
const lineupOf = (card: Lineup): TeamLineup => {
  const slots = Arr.map(card.slots, (player) => player.id)
  const designatedHitterSlot = card.designatedHitterSlot
  const designated = Option.flatMap(
    designatedHitterSlot, (slot) => Arr.get(slots, slot - 1),
  )
  const pitcher = card.fielders[FieldingPosition.enums.Pitcher].id
  const heldSlot = (player: PlayerId, index: number):
    readonly [PlayerId, number] => [player, index + 1]
  return {
    slots,
    fielders: Rec.map(fielderIdsOf(card.fielders), Option.some),
    designatedHitterSlot,
    designatedHitterStatus: Option.isSome(designatedHitterSlot)
      ? DesignatedHitterStatus.enums.Active
      : DesignatedHitterStatus.enums.NotUsed,
    dualRoleStarter: Option.filter(designated, (player) => player === pitcher),
    pitcherMayNotReturn: false,
    displaced: Arr.empty(),
    pitchersInRun: Arr.empty(),
    left: Arr.empty(),
    slotsHeld: Rec.fromEntries(Arr.map(slots, heldSlot)),
  }
}

/** The identifier of the player at each of the nine positions. */
const fielderIdsOf = (
  fielders: Lineup["fielders"],
): Readonly<Record<FieldingPosition, PlayerId>> => {
  const idAt = (position: FieldingPosition) => fielders[position].id
  return {
    [FieldingPosition.enums.Pitcher]: idAt(FieldingPosition.enums.Pitcher),
    [FieldingPosition.enums.Catcher]: idAt(FieldingPosition.enums.Catcher),
    [FieldingPosition.enums.FirstBase]: idAt(FieldingPosition.enums.FirstBase),
    [FieldingPosition.enums.SecondBase]: idAt(
      FieldingPosition.enums.SecondBase,
    ),
    [FieldingPosition.enums.ThirdBase]: idAt(FieldingPosition.enums.ThirdBase),
    [FieldingPosition.enums.Shortstop]: idAt(FieldingPosition.enums.Shortstop),
    [FieldingPosition.enums.LeftField]: idAt(FieldingPosition.enums.LeftField),
    [FieldingPosition.enums.CenterField]: idAt(
      FieldingPosition.enums.CenterField,
    ),
    [FieldingPosition.enums.RightField]: idAt(
      FieldingPosition.enums.RightField,
    ),
  }
}
