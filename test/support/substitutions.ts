import { Schema } from "effect"
import {
  GameEventKind,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import {
  BattingSlot,
  RulesProfile,
  Team,
  type EncodedGameSetup,
} from "../../src/domain/game.ts"
import {
  SubstitutionRoleTag,
  type FieldingPosition,
  type SubstitutionRole,
} from "../../src/domain/positions.ts"
import { legalCard, player, type LineupKind } from "./cards.ts"
import { decoded } from "./issues.ts"
import { seeded, type Seed } from "./step.ts"

/** Decode a slot for an expected substitution refusal (section 8.6). */
export const battingSlot = (slot: number): BattingSlot =>
  decoded(Schema.decodeUnknownResult(BattingSlot)(slot))

/** A substitution fixture for design section 7.8. */
export const substitute = (
  team: Team,
  id: string,
  role: SubstitutionRole,
  slot?: number,
): EncodedGameEvent => ({
  _tag: GameEventKind.enums.Substitution,
  team,
  player: player(id),
  role,
  ...(slot === undefined ? {} : { slot }),
})

/** A fielding assignment in a section 7.8 substitution. */
export const fielder = (position: FieldingPosition): SubstitutionRole => ({
  _tag: SubstitutionRoleTag.enums.Fielder,
  position,
})

/** Both lineup cards for section 7.8 substitution tests. */
export const lineupSetup = (
  home: LineupKind,
  visitors: LineupKind = "none",
): EncodedGameSetup => ({
  rulesProfile: RulesProfile.enums.MlbRegularSeason,
  teams: {
    [Team.enums.VisitingTeam]: { id: "V", name: "Visitors" },
    [Team.enums.HomeTeam]: { id: "H", name: "Home" },
  },
  lineups: {
    [Team.enums.VisitingTeam]: legalCard(visitors, "v"),
    [Team.enums.HomeTeam]: legalCard(home, "h"),
  },
})

/** A state seeded with the lineup kinds in design section 7.8. */
export const lineupGame = (
  home: LineupKind,
  visitors: LineupKind = "none",
  seed: Seed = {},
) => seeded(seed, lineupSetup(home, visitors))
