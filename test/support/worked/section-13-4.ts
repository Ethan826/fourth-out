// Design section 13.4: retroactive corrections, the flags they produce,
// and defaults. Stored entries only; each case is its own ledger. The
// correction the section says is refused at its own place is an attempt,
// kept apart from every ledger.
import { Base } from "../../../src/domain/bases.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../../src/domain/pitch.ts"
import { BattedBallType, BatterResult } from "../../../src/domain/plays.ts"
import { FieldingPosition } from "../../../src/domain/positions.ts"
import {
  batterPlay,
  correctEntry,
  credit,
  home,
  out,
  pitch,
  recordEntry,
} from "../encoded.ts"
import { boxFour } from "./section-13-1.ts"
import { onDeviceA, foulOnB } from "./section-13-3.ts"
import { setupOneA } from "./setup.ts"

/** First case: `10@A` corrects Lowenstein's single to a fly out to left. */
export const flyOutCorrection: ReadonlyArray<EncodedGameEntry> = [
  ...boxFour,
  correctEntry(
    "10@A",
    "9@A",
    "7@A",
    batterPlay(BatterResult.enums.FieldedOut, "b3", {
      fielders: [FieldingPosition.enums.LeftField],
      battedBall: { type: BattedBallType.enums.Fly },
    }),
  ),
]

/** Second case: `10@A` removes the passed ball and keeps the pitch. */
export const passedBallRemoved: ReadonlyArray<EncodedGameEntry> = [
  ...boxFour,
  correctEntry("10@A", "9@A", "8@A", pitch(PitchOutcome.enums.IntentionalBall)),
]

/** D1's single, which the third case's `8@B` records. */
const singleOnB = batterPlay(BatterResult.enums.Single, "d1", {
  fielders: [FieldingPosition.enums.CenterField],
})

/** Section 13.3 to `6@B`, then the in-play pitch and the single, two acts. */
export const beforePlayCorrectedAlone: ReadonlyArray<EncodedGameEntry> = [
  ...onDeviceA,
  foulOnB,
  recordEntry("7@B", "6@B", "6@B", pitch(PitchOutcome.enums.InPlay)),
  recordEntry("8@B", "7@B", "7@B", singleOnB),
]

/** Third case: `9@B` corrects the in-play pitch to a hit batter. */
export const hitBatterCorrection: ReadonlyArray<EncodedGameEntry> = [
  ...beforePlayCorrectedAlone,
  correctEntry("9@B", "8@B", "7@B", pitch(PitchOutcome.enums.HitBatter)),
]

/** First control: `9@B` corrects the pitch to an unknown one instead. */
export const unknownPitchControl: ReadonlyArray<EncodedGameEntry> = [
  ...beforePlayCorrectedAlone,
  correctEntry("9@B", "8@B", "7@B", pitch(PitchOutcome.enums.Unknown)),
]

/** Second control: `9@B` kept, and `10@B` corrects the play to a hit by pitch. */
export const hitByPitchControl: ReadonlyArray<EncodedGameEntry> = [
  ...hitBatterCorrection,
  correctEntry(
    "10@B",
    "9@B",
    "8@B",
    batterPlay(BatterResult.enums.HitByPitch, "d1"),
  ),
]

/**
 * Without `9@B`: the attempted correction of `8@B` alone to the hit by
 * pitch, tried on the ledger up to `8@B`. With `7@B` still in play, the
 * hit by pitch is refused at its own place, so `decideCorrect` refuses
 * the act and writes nothing (design sections 5.4 and 13.4). It is kept
 * for that decide test and is no stored entry (review mxq6fkan-how1ag,
 * F5).
 */
export const playCorrectedAloneAttempt = {
  ledger: beforePlayCorrectedAlone,
  target: "8@B",
  events: [batterPlay(BatterResult.enums.HitByPitch, "d1")],
} as const

/** Fourth case: the imported file's ledger, `1@A` to `6@A`. */
export const imported: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry(
    "2@A",
    "1@A",
    "1@A",
    batterPlay(BatterResult.enums.Single, "d1", {
      fielders: [FieldingPosition.enums.CenterField],
    }),
  ),
  recordEntry(
    "3@A",
    "2@A",
    "2@A",
    batterPlay(BatterResult.enums.Strikeout, "d2"),
  ),
  recordEntry("4@A", "3@A", "3@A", batterPlay(BatterResult.enums.Walk, "d3")),
  recordEntry(
    "5@A",
    "4@A",
    "4@A",
    batterPlay(BatterResult.enums.Strikeout, "d4"),
  ),
  recordEntry(
    "6@A",
    "5@A",
    "5@A",
    batterPlay(BatterResult.enums.Single, "d5", {
      fielders: [FieldingPosition.enums.RightField],
      runners: {
        [Base.enums.Second]: home(1),
        [Base.enums.First]: out(Base.enums.Third, {
          credits: [
            credit(
              FieldingPosition.enums.RightField,
              FieldingPosition.enums.ThirdBase,
            ),
          ],
          order: 2,
        }),
      },
    }),
  ),
]

/** The fourth case after `7@A`, which corrects D1's single to a triple. */
export const importedThenTriple: ReadonlyArray<EncodedGameEntry> = [
  ...imported,
  correctEntry(
    "7@A",
    "6@A",
    "2@A",
    batterPlay(BatterResult.enums.Triple, "d1", {
      fielders: [FieldingPosition.enums.CenterField],
    }),
  ),
]
