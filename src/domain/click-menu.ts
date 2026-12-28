import { Schema, type Option } from "effect"
import type { ClickButton } from "./click-button.ts"
import type {
  ClickActResult, ClickEntry, ClickResult, ClickResultKind,
} from "./click-play.ts"

/** The three fixed groups of buttons in the click-entry design. */
export const ClickButtonGroup = Schema.Enum({
  BallInPlay: "ballInPlayButtons",
  Runners: "runnerButtons",
  Other: "otherButtons",
})

/** The display group of a button. */
export type ClickButtonGroup = typeof ClickButtonGroup.Type

/** The button menu's refusal when the basepaths are empty. */
export const ClickButtonRefusalKind = Schema.Enum({
  NobodyOnBase: "NobodyOnBase",
})

/** The first trial's refusal or the empty-basepaths guard. */
export type ClickButtonRefusal<Refusal> =
  | Extract<ClickResult<Refusal>, {
    readonly _tag:
      | typeof ClickResultKind.enums.Misfit
      | typeof ClickResultKind.enums.Refused
  }>
  | { readonly _tag: typeof ClickButtonRefusalKind.enums.NobodyOnBase }

/** One button in its fixed display group and its availability now. */
export interface ClickButtonStatus<Refusal> {
  /** The button to display. */
  readonly button: ClickButton
  /** Where the button is displayed. */
  readonly group: ClickButtonGroup
  /** None when ready, otherwise the reason the button is dimmed. */
  readonly refusal: Option.Option<ClickButtonRefusal<Refusal>>
}

/** The full click-entry button menu at one point in the game. */
export interface ClickButtonMenu<Refusal> {
  /** All 28 buttons in display order. */
  readonly buttons: ReadonlyArray<ClickButtonStatus<Refusal>>
  /** The group suggested by the pending pitch result. */
  readonly wanted:
    | typeof ClickButtonGroup.enums.BallInPlay
    | typeof ClickButtonGroup.enums.Runners
}

/**
 * One ranked destination entry and its act before the scorer supplies facts.
 */
export interface ClickChoice<Refusal> {
  /** The proposed places and order of the play. */
  readonly entry: ClickEntry
  /** The checked act or the questions still to answer. */
  readonly act: ClickActResult<Refusal>
}
