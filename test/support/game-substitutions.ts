import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import type { Scorer } from "../features/step-oracle-game.ts"
import { chooser, oneOf, type Choose } from "./choices.ts"
import { fielder, substitute } from "./substitutions.ts"

const positions = Object.values(FieldingPosition.enums)
const R = SubstitutionRoleTag.enums
const P = FieldingPosition.enums.Pitcher

/** Sample earlier pitchers for the active DH slot of the defense (R10). */
const fromEarlierPitcher = ({ plain, lineups }: Scorer, choose: Choose) => {
  const team = plain.top ? Team.enums.HomeTeam : Team.enums.VisitingTeam
  const lineup = lineups[plain.top ? 1 : 0]
  if (lineup.status !== DesignatedHitterStatus.enums.Active ||
      lineup.dhSlot === undefined || choose(4) === 0) return undefined
  const current = lineup.defense.get(P)
  const earlier = [...lineup.mound].filter((player) => player !== current)
  const pitcher = oneOf(choose, earlier, undefined)
  return pitcher === undefined ? undefined : substitute(
    team, pitcher, { _tag: R.DesignatedHitter }, lineup.dhSlot,
  )
}

/** Draw both legal and illegal lineup changes from the plain scorer (7.8). */
export const generatedChange = (
  seed: number, index: number, scorer: Scorer,
): EncodedGameEvent => {
  const earlier = fromEarlierPitcher(scorer, chooser(seed))
  return earlier ?? generalChange(seed, index, scorer)
}

const generalChange = (
  seed: number, index: number, { plain, lineups }: Scorer,
): EncodedGameEvent => {
  const choose = chooser(seed)
  const home = choose(2) === 0
  const team = home ? Team.enums.HomeTeam : Team.enums.VisitingTeam
  const teamIndex = home ? 1 : 0
  const lineup = lineups[teamIndex]
  const assigned = choose(2) === 0
  const batter = lineup.batters[choose(9)]
  const id = assigned && batter !== undefined ? batter : `sub${String(index)}`
  const due = plain.due[teamIndex] + 1
  const slot = choose(2) === 0 ? due : choose(9) + 1
  const runner = oneOf(choose, plain.bases, undefined)
  const occupiedSlot = lineup.batters.findIndex((each) => each === runner) + 1
  switch (choose(6)) {
    case 0: return substitute(team, id, { _tag: R.PinchHitter }, slot)
    case 1: return substitute(
      team, id, { _tag: R.PinchRunner }, occupiedSlot || slot,
    )
    case 2: return substitute(team, id, { _tag: R.DesignatedHitter },
      lineup.dhSlot ?? slot)
    case 3: return substitute(team, id, fielder(P))
    default: return substitute(
      team, id, fielder(oneOf(choose, positions, P)), slot,
    )
  }
}
