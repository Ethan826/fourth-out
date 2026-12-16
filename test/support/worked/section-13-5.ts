// Design section 13.5: a pitching change in the middle of Ripken's plate
// appearance. Stored entries only.
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { GameEventKinds } from "../../../src/domain/events.ts"
import { Teams } from "../../../src/domain/game.ts"
import { PitchOutcomes } from "../../../src/domain/pitch.ts"
import { BatterResults } from "../../../src/domain/plays.ts"
import {
  FieldingPositions,
  SubstitutionRoles,
} from "../../../src/domain/positions.ts"
import { batterPlay, pitch, recordEntry } from "../encoded.ts"
import { boxFour } from "./section-13-1.ts"

/** A ball. */
const ball = pitch(PitchOutcomes.Ball)

/** Section 13.1's ledger, then `10@A` to `14@A`. */
export const pitchingChange: ReadonlyArray<EncodedGameEntry> = [
  ...boxFour,
  recordEntry("10@A", "9@A", "9@A", ball),
  recordEntry("11@A", "10@A", "10@A", ball),
  recordEntry("12@A", "11@A", "11@A", {
    _tag: GameEventKinds.Substitution,
    team: Teams.VisitingTeam,
    player: { id: "r1", name: "R1" },
    role: {
      _tag: SubstitutionRoles.Fielder,
      position: FieldingPositions.Pitcher,
    },
  }),
  recordEntry("13@A", "12@A", "12@A", ball),
  recordEntry(
    "14@A",
    "13@A",
    "13@A",
    ball,
    batterPlay(BatterResults.Walk, "ripkc001"),
  ),
]
