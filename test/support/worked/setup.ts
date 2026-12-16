// The setup `1@A` that the worked examples of design section 13 share:
// Detroit at Baltimore, June 27, 1982, both teams with a separate
// designated hitter. Baltimore's order follows the note's box 4; the
// rest is illustrative, as section 13 says, and so are the identifiers.
import type { EncodedGameSetup } from "../../../src/domain/game.ts"
import { RulesProfiles, Teams } from "../../../src/domain/game.ts"
import { FieldingPositions } from "../../../src/domain/positions.ts"
import { setupEntry } from "../encoded.ts"

/** A player as encoded. */
const player = (id: string, name: string) => ({ id, name })

/** Detroit's batting order, D1 to D9, with Fahey (D9) catching. */
export const detroitOrder = [
  "d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "d9",
] as const

/** Baltimore's batting order: Bumbry, Dwyer, Lowenstein, Murray, Ripken, ... */
export const baltimoreOrder = [
  "bumba001", "b2", "b3", "murre001", "ripkc001", "b6", "b7", "b8", "b9",
] as const

/** Detroit's card: D7 the designated hitter, Morris pitching. */
const detroit = {
  slots: [
    player("d1", "D1"),
    player("d2", "D2"),
    player("d3", "D3"),
    player("d4", "D4"),
    player("d5", "D5"),
    player("d6", "D6"),
    player("d7", "D7"),
    player("d8", "D8"),
    player("d9", "Bill Fahey"),
  ],
  fielders: {
    [FieldingPositions.Pitcher]: player("morrj001", "Jack Morris"),
    [FieldingPositions.Catcher]: player("d9", "Bill Fahey"),
    [FieldingPositions.FirstBase]: player("d4", "D4"),
    [FieldingPositions.SecondBase]: player("d2", "D2"),
    [FieldingPositions.ThirdBase]: player("d6", "D6"),
    [FieldingPositions.Shortstop]: player("d3", "D3"),
    [FieldingPositions.LeftField]: player("d5", "D5"),
    [FieldingPositions.CenterField]: player("d1", "D1"),
    [FieldingPositions.RightField]: player("d8", "D8"),
  },
  designatedHitterSlot: 7,
} as const

/** Baltimore's card: B9 the designated hitter, BP pitching. */
const baltimore = {
  slots: [
    player("bumba001", "Al Bumbry"),
    player("b2", "Jim Dwyer"),
    player("b3", "John Lowenstein"),
    player("murre001", "Eddie Murray"),
    player("ripkc001", "Cal Ripken"),
    player("b6", "Terry Crowley"),
    player("b7", "Joe Nolan"),
    player("b8", "Lenn Sakata"),
    player("b9", "B9"),
  ],
  fielders: {
    [FieldingPositions.Pitcher]: player("bp", "BP"),
    [FieldingPositions.Catcher]: player("b7", "Joe Nolan"),
    [FieldingPositions.FirstBase]: player("murre001", "Eddie Murray"),
    [FieldingPositions.SecondBase]: player("b8", "Lenn Sakata"),
    [FieldingPositions.ThirdBase]: player("b6", "Terry Crowley"),
    [FieldingPositions.Shortstop]: player("ripkc001", "Cal Ripken"),
    [FieldingPositions.LeftField]: player("b3", "John Lowenstein"),
    [FieldingPositions.CenterField]: player("bumba001", "Al Bumbry"),
    [FieldingPositions.RightField]: player("b2", "Jim Dwyer"),
  },
  designatedHitterSlot: 9,
} as const

/** The setup of section 13, encoded. */
export const boxFourSetup: EncodedGameSetup = {
  rulesProfile: RulesProfiles.MlbRegularSeason,
  teams: {
    [Teams.VisitingTeam]: { id: "DET", name: "Detroit Tigers" },
    [Teams.HomeTeam]: { id: "BAL", name: "Baltimore Orioles" },
  },
  lineups: { [Teams.VisitingTeam]: detroit, [Teams.HomeTeam]: baltimore },
}

/** The setup entry `1@A`. */
export const setupOneA = setupEntry("1@A", boxFourSetup)

/**
 * The batter due at each of `count` outs made by strikeouts alone from the
 * start of the game, three per half-inning, each team's order cycling.
 */
export const dueForStrikeouts = (count: number): ReadonlyArray<string> =>
  Array.from({ length: count }, (_, index) => {
    const half = Math.floor(index / 3)
    const order = half % 2 === 0 ? detroitOrder : baltimoreOrder
    const place = (Math.floor(half / 2) * 3 + (index % 3)) % 9
    return order[place] ?? ""
  })
