/**
 * The gate every field action passes before it is scored, and the step
 * of a pitch (sections 8.2 and 8.3). See step.ts for check order.
 */
import { Record as Rec, Result } from "effect"
import type { EventRef } from "../domain/effective.ts"
import type { PitchOutcome } from "../domain/pitch.ts"
import type { GameState } from "../domain/state.ts"
import { participated } from "./appearance-entries.ts"
import { runnersOn } from "./batter-awards.ts"
import { checkDefense, type Battery } from "./defense.ts"
import { setPlacedBattery } from "./placed-runner.ts"
import { afterPitch, pitchAfterEnd } from "./plate-appearance.ts"
import { fieldingTeam } from "./sides.ts"
import { applied, passing, type Stepped } from "./step-result.ts"
import { closeSubstitutionRun } from "./substitution-lineup.ts"
import { thirdStrikeMoment } from "./third-strike.ts"

/** The state with a new open plate appearance (section 8.4). */
export const withPlate = (
  state: GameState,
  plateAppearance: GameState["plateAppearance"],
): GameState => ({ ...state, plateAppearance })

/**
 * Gate field actions on the defense, provisionally close both runs and
 * mark participation (rulings 10, 11). See step.ts for check order.
 * Scoring commits the changes only on success (section 8.2).
 */
export const onField = (
  state: GameState,
  ref: EventRef,
  score: (ready: GameState, battery: Battery) => Stepped,
): Stepped => {
  const defense = fieldingTeam(state.half)
  return Result.flatMap(checkDefense(state.lineups[defense], defense, ref),
    (battery) => score({
      ...setPlacedBattery(state, battery),
      lineups: Rec.map(state.lineups, closeSubstitutionRun),
      plateAppearance: participated(state.plateAppearance),
    }, battery))
}

/**
 * A pitch: check (e), then the count, pending result and runners when it
 * was thrown (section 8.3, OBR rules 5.05(a)(2) and 5.06(b)(4)(F)).
 */
export const stepPitch = (
  state: GameState,
  ref: EventRef,
  outcome: PitchOutcome,
): Stepped =>
  Result.flatMap(passing(pitchAfterEnd(state.plateAppearance, ref)), () => {
    const plate = afterPitch(state.plateAppearance, ref, outcome, {
      mayRunOnThirdStrike: thirdStrikeMoment(state, outcome),
      runnersAtPitch: runnersOn(state),
    })
    return applied(withPlate(state, plate))
  })
