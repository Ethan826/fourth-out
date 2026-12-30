import { Data, Schema, type Array as Arr } from "effect"
import type { RunnerOrigin } from "./bases.ts"
import type { ClickEntry } from "./click-play.ts"
import type { EffectiveEvent } from "./effective.ts"
import type { BatterPlay, Comment, GameEvent } from "./events.ts"
import type { EntryId } from "./ledger.ts"
import type { OnPitchChoice } from "./on-pitch.ts"
import { PitchOutcome } from "./pitch.ts"
import type { GameState } from "./state.ts"

/**
 * Actions in “Backing out” and the on-pitch action from “The play”.
 * The on-pitch action is offered through the runner prompt.
 */
export const ResultChoice = Schema.Enum({
  MistypedLastPitch: "mistypedLastPitch",
  AtBatWentOn: "atBatWentOn",
  KeptAtPlate: "keptAtPlate",
  ChangeResult: "changeResult",
  JoinOnPitch: "joinOnPitch",
})

/** One action from “Backing out” or the runner prompt in “The play”. */
export type ResultChoice = typeof ResultChoice.Type

/** The ball or called strike offered for a hit batter in “Backing out”. */
export type KeptPitchOutcome =
  | typeof PitchOutcome.enums.Ball
  | typeof PitchOutcome.enums.CalledStrike

/** An event kept with its replay state for “Backing out”. */
export interface BeforeResult {
  /** The event, with its recorded reference and version history. */
  readonly event: EffectiveEvent<GameEvent>
  /** The state immediately before this event was applied. */
  readonly before: GameState
}

/**
 * A result for “Backing out”. It is the sole completing play in the act
 * and can be followed there by comments only.
 */
export interface RecordedResult {
  /** The act's original record, even when a correction is in force. */
  readonly record: EntryId
  /** The applied result in its current version, with all its version IDs. */
  readonly play: EffectiveEvent<typeof BatterPlay.Type>
  /** The state immediately before the result, including any preceding pitch. */
  readonly before: GameState
  /** The state immediately after the result. */
  readonly after: GameState
  /** All earlier events of this act in order, empty for a bare result. */
  readonly prefix: ReadonlyArray<BeforeResult>
  /** Comments following the result in order, empty when there are none. */
  readonly comments: ReadonlyArray<typeof Comment.Type>
}

/** The checked list or hand-set start from the prompt in “The play”. */
export type OnPitchOffer<Refusal> =
  | {
    /** Nonempty checked choices, in table order. */
    readonly choices: Arr.NonEmptyReadonlyArray<OnPitchChoice<Refusal>>
  }
  | {
    /** The hand-set starting entry when the checked list is empty. */
    readonly entry: ClickEntry
  }

/** A joined-play proposal from “The play” with any uncounted crossings. */
export interface ChangedResult<Decided> {
  /** The correction to the act, with the proposed replay. */
  readonly decided: Decided
  /** The origins of runners who crossed without scoring, empty if none. */
  readonly uncounted: ReadonlyArray<RunnerOrigin>
}

/** “Backing out” is closed for the act named by the scorer. */
export class ResultNotLatest extends Data.TaggedError("ResultNotLatest")<{
  /** The identifier the scorer supplied, including an unknown identifier. */
  readonly named: EntryId
}> {}

/** The action is unavailable under “Backing out” or “The play”. */
export class ChoiceNotOffered extends Data.TaggedError("ChoiceNotOffered")<{
  /** The identifier the scorer supplied for the act. */
  readonly named: EntryId
  /** The unavailable choice, including the on-pitch runner action. */
  readonly choice: ResultChoice
}> {}
