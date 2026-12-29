import { Array as Arr, Option } from "effect"
import { ClickButton } from "../domain/click-button.ts"
import type { BatterPlay } from "../domain/events.ts"
import type { LikelyResults } from "../domain/likely-results.ts"
import {
  runnerButtons, type RunnerButtonAfter,
} from "../domain/on-pitch.ts"
import type { GameState } from "../domain/state.ts"
import { buttonsAt } from "./click-buttons.ts"
import { occupiedBases } from "./click-menu-trials.ts"
import type { ClickIdentity } from "./click-play.ts"
import { onPitchChoices, onPitchRow } from "./on-pitch-choices.ts"
import type { Inconsistency } from "./step.ts"

/** Give both timings for the nine runner buttons, in display order. */
export const runnerButtonsAfter = (
  table: LikelyResults, state: GameState, recorded: typeof BatterPlay.Type,
  after: GameState, identity: ClickIdentity,
): ReadonlyArray<RunnerButtonAfter<Inconsistency>> => {
  const statuses = buttonsAt(table, after, identity).buttons
  const hasRunners = Arr.isReadonlyArrayNonEmpty(occupiedBases(state))
  return Arr.getSomes(Arr.map(runnerButtons, (button) => {
    const status = Arr.findFirst(statuses, (each) => each.button === button)
    const onPitch = button !== ClickButton.enums.Balk &&
      (Arr.isReadonlyArrayNonEmpty(
        onPitchChoices(table, state, recorded, button, identity),
      ) || (hasRunners && Arr.isReadonlyArrayEmpty(
        onPitchRow(table, state, button),
      )))
    return Option.map(status, ({ refusal }) => ({
      button, onPitch, nextAtBat: Option.isNone(refusal),
      refusal: onPitch ? Option.none() : refusal,
    }))
  }))
}
