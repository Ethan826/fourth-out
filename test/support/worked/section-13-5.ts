// Design section 13.5: a pitching change in the middle of Ripken's plate
// appearance. Stored entries only.
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { GameEventKind } from "../../../src/domain/events.ts"
import { Team } from "../../../src/domain/game.ts"
import { PitchOutcome } from "../../../src/domain/pitch.ts"
import { BatterResult } from "../../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
} from "../../../src/domain/positions.ts"
import { batterPlay, pitch, recordEntry } from "../encoded.ts"
import { boxFour } from "./section-13-1.ts"

/** A ball. */
const ball = pitch(PitchOutcome.enums.Ball)

/** Section 13.1's ledger, then `10@A` to `14@A`. */
export const pitchingChange: ReadonlyArray<EncodedGameEntry> = [
  ...boxFour,
  recordEntry("10@A", "9@A", "9@A", ball),
  recordEntry("11@A", "10@A", "10@A", ball),
  recordEntry("12@A", "11@A", "11@A", {
    _tag: GameEventKind.enums.Substitution,
    team: Team.enums.VisitingTeam,
    player: { id: "r1", name: "R1" },
    role: {
      _tag: SubstitutionRoleTag.enums.Fielder,
      position: FieldingPosition.enums.Pitcher,
    },
  }),
  recordEntry("13@A", "12@A", "12@A", ball),
  recordEntry(
    "14@A",
    "13@A",
    "13@A",
    ball,
    batterPlay(BatterResult.enums.Walk, "ripkc001"),
  ),
]
