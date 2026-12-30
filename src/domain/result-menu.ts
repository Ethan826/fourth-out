import { Data, Schema, type Array as Arr } from "effect"
import type { RunnerOrigin } from "./bases.ts"
import type { ClickEntry } from "./click-play.ts"
import type { EffectiveEvent } from "./effective.ts"
import type { BatterPlay, Comment, GameEvent } from "./events.ts"
import type { EntryId } from "./ledger.ts"
import type { OnPitchChoice } from "./on-pitch.ts"
import { PitchOutcome } from "./pitch.ts"
import type { GameState } from "./state.ts"

/** Choices for editing the latest result, including the runner prompt. */
export const ResultChoice = Schema.Enum({
  MistypedLastPitch: "mistypedLastPitch",
  AtBatWentOn: "atBatWentOn",
  KeptAtPlate: "keptAtPlate",
  ChangeResult: "changeResult",
  JoinOnPitch: "joinOnPitch",
})

/** A choice to check against the latest applied result. */
export type ResultChoice = typeof ResultChoice.Type

/** The hit pitch can be replaced by a ball or a called strike. */
export type KeptPitchOutcome =
  | typeof PitchOutcome.enums.Ball
  | typeof PitchOutcome.enums.CalledStrike

/** An event in the act leading up to an applied result. */
export interface BeforeResult {
  /** The event, with its recorded reference and version history. */
  readonly event: EffectiveEvent<GameEvent>
  /** The state immediately before this event was applied. */
  readonly before: GameState
}

/** The sole completing play of an act, followed only by comments. */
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

/** A runner button opens a checked list or starts a hand-set entry. */
export type OnPitchOffer<Refusal> =
  | {
    /** Nonempty checked choices, in table order. */
    readonly choices: Arr.NonEmptyReadonlyArray<OnPitchChoice<Refusal>>
  }
  | {
    /** The hand-set starting entry when the checked list is empty. */
    readonly entry: ClickEntry
  }

/** A single joined-play write and the runs to show before writing it. */
export interface ChangedResult<Decided> {
  /** The correction to the act, with the proposed replay. */
  readonly decided: Decided
  /** The origins of runners who crossed without scoring, empty if none. */
  readonly uncounted: ReadonlyArray<RunnerOrigin>
}

/** The act named by the scorer does not contain the latest result. */
export class ResultNotLatest extends Data.TaggedError("ResultNotLatest")<{
  /** The identifier the scorer supplied, including an unknown identifier. */
  readonly named: EntryId
}> {}

/** The latest result does not offer the requested menu or runner choice. */
export class ChoiceNotOffered extends Data.TaggedError("ChoiceNotOffered")<{
  /** The identifier the scorer supplied for the act. */
  readonly named: EntryId
  /** The unavailable choice, including the on-pitch runner action. */
  readonly choice: ResultChoice
}> {}
