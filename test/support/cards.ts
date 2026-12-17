// Lineup cards for the card check's tests, built as encoded values from
// players named by identifier, and decoded into a setup.
import { assert } from "@effect/vitest"
import { Result } from "effect"
import type { EncodedGameSetup, GameSetup } from "../../src/domain/game.ts"
import {
  decodeGameSetup,
  RulesProfile,
  Team,
} from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

/** An encoded card. */
export type Card = EncodedGameSetup["lineups"][Team]

/** An encoded player. */
type Player = Card["slots"][number]

/** The kinds of lineup of section 7.8. */
export type LineupKind = "none" | "separate" | "pitcherAsHitter"

/** A player whose name is his identifier unless one is given. */
export const player = (id: string, name = id): Player => ({ id, name })

/** The positions, pitcher first, in the vocabulary's order. */
export const positions = Object.values(FieldingPosition.enums)

/** Fielders from nine players, in the order of `positions`. */
export const fieldersOf = (players: ReadonlyArray<Player>): Card["fielders"] => {
  const at = (index: number) => players[index] ?? player("missing")
  return {
    [FieldingPosition.enums.Pitcher]: at(0),
    [FieldingPosition.enums.Catcher]: at(1),
    [FieldingPosition.enums.FirstBase]: at(2),
    [FieldingPosition.enums.SecondBase]: at(3),
    [FieldingPosition.enums.ThirdBase]: at(4),
    [FieldingPosition.enums.Shortstop]: at(5),
    [FieldingPosition.enums.LeftField]: at(6),
    [FieldingPosition.enums.CenterField]: at(7),
    [FieldingPosition.enums.RightField]: at(8),
  }
}

/** Nine players as a batting order. */
export const slotsOf = (players: ReadonlyArray<Player>): Card["slots"] => {
  const at = (index: number) => players[index] ?? player("missing")
  return [at(0), at(1), at(2), at(3), at(4), at(5), at(6), at(7), at(8)]
}

/** Players `prefix1` to `prefix9`. */
const nine = (prefix: string) =>
  Array.from({ length: 9 }, (_, index) => player(`${prefix}${String(index + 1)}`))

/**
 * A legal card of each kind, with identifiers from `prefix`. Slot 9 is the
 * designated hitter's when there is one; the pitcher is `prefix9` with no
 * DH and under rule 5.11(b), and `prefix10` with a separate DH.
 */
export const legalCard = (kind: LineupKind, prefix: string): Card => {
  const batters = nine(prefix)
  const ninth = batters[8] ?? player("missing")
  const otherEight = batters.slice(0, 8)
  if (kind === "none") {
    return { slots: slotsOf(batters), fielders: fieldersOf([ninth, ...otherEight]) }
  }
  const pitcher = kind === "separate" ? player(`${prefix}10`) : ninth
  return {
    slots: slotsOf(batters),
    fielders: fieldersOf([pitcher, ...otherEight]),
    designatedHitterSlot: 9,
  }
}

/** A setup with the two cards, decoded. */
export const setupWith = (visitors: Card, home: Card): GameSetup =>
  Result.match(
    decodeGameSetup({
      rulesProfile: RulesProfile.enums.MlbRegularSeason,
      teams: {
        [Team.enums.VisitingTeam]: { id: "V", name: "Visitors" },
        [Team.enums.HomeTeam]: { id: "H", name: "Home" },
      },
      lineups: {
        [Team.enums.VisitingTeam]: visitors,
        [Team.enums.HomeTeam]: home,
      },
    }),
    {
      onSuccess: (setup) => setup,
      onFailure: (error) => assert.fail(`setup refused: ${error.message}`),
    },
  )
