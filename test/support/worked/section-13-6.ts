// Design section 13.6: an extra half-inning with the runner placed on
// second. Stored entries only; no entry places a runner.
import { Base } from "../../../src/domain/bases.ts"
import { GameEventKind } from "../../../src/domain/events.ts"
import { Team } from "../../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { BatterResult } from "../../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
} from "../../../src/domain/positions.ts"
import { appended, batterPlay, home, recordEntry } from "../encoded.ts"
import { dueForStrikeouts, setupOneA } from "./setup.ts"

/** A strikeout by `batter`. */
const strikeout = (batter: string) =>
  batterPlay(BatterResult.enums.Strikeout, batter)

/** `2@A` to `55@A`: nine innings of strikeouts by the batter due, 0-0. */
const nineScorelessInnings = appended(
  "1@A",
  2,
  dueForStrikeouts(54).map(strikeout),
)

/** The ledger `1@A` to `61@A`. */
export const extraInning: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  ...nineScorelessInnings,
  recordEntry(
    "56@A",
    "55@A",
    "55@A",
    batterPlay(BatterResult.enums.Single, "d1", {
      fielders: [FieldingPosition.enums.CenterField],
      runners: { [Base.enums.Second]: home() },
    }),
  ),
  ...appended("56@A", 57, ["d2", "d3", "d4"].map(strikeout)),
  recordEntry("60@A", "59@A", "59@A", {
    _tag: GameEventKind.enums.Substitution,
    team: Team.enums.HomeTeam,
    player: { id: "pr", name: "PR" },
    slot: 9,
    role: { _tag: SubstitutionRoleTag.enums.PinchRunner },
  }),
  recordEntry(
    "61@A",
    "60@A",
    "60@A",
    batterPlay(BatterResult.enums.HomeRun, "bumba001"),
  ),
]
