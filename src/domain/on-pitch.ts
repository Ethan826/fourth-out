import type { Option } from "effect"
import type { ClickButtonRefusal } from "./click-menu.ts"
import type { ClickEntry, ClickResult } from "./click-play.ts"
import { PlayButton } from "./likely-results.ts"

const button = PlayButton.enums

/** Runner buttons in click-menu display order, across both groups. */
export const runnerButtons = [
  button.Steal, button.CaughtStealing, button.WildPitch, button.PassedBall,
  button.Balk, button.Pickoff, button.PickoffCaughtStealing,
  button.DefensiveIndifference, button.OtherAdvance,
] as const

/** A button that can supply an alongside runner play. */
export type RunnerButton = typeof runnerButtons[number]

/** One listed entry for the pitch and its decision before answers. */
export interface OnPitchChoice<Refusal> {
  /** The destinations of the batter and every occupied base. */
  readonly entry: ClickEntry
  /** The joined play or its unanswered fielding questions. */
  readonly act: ClickResult<Refusal>
}

/** What one runner button can do immediately after a batter result. */
export interface RunnerButtonAfter<Refusal> {
  /** The button in the usual display order. */
  readonly button: RunnerButton
  /** Whether the runner action can be offered on the result's pitch. */
  readonly onPitch: boolean
  /** Whether the runner action can be offered in the next at-bat. */
  readonly nextAtBat: boolean
  /** The after-state refusal when neither option is ready, otherwise none. */
  readonly refusal: Option.Option<ClickButtonRefusal<Refusal>>
}
