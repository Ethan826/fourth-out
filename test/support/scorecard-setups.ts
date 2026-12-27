import { Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { id } from "./encoded.ts"
import { boxFourSetup } from "./worked/setup.ts"

/** A decodable setup whose first two visiting slots name one player. */
export const refusedLineup = (setup: EncodedGameSetup): EncodedGameSetup => {
  const team = Team.enums.VisitingTeam
  const lineup = setup.lineups[team]
  const [first, , ...tail] = lineup.slots
  return {
    ...setup,
    lineups: { ...setup.lineups, [team]: { ...lineup, slots: [first, first, ...tail] } },
  }
}

/** An imported correction of the root to a lineup replay refuses. */
export const refusedSetupCorrection = (version: string, parent: string): EncodedGameEntry => ({
  id: id(version),
  parents: [id(parent)],
  act: {
    _tag: EntryKind.enums.Correct,
    target: id("1@A"),
    replacement: { _tag: EntryKind.enums.Setup, setup: refusedLineup(boxFourSetup) },
  },
})
