import { Data, Schema, type Option } from "effect"
import type { DivergenceEntry } from "./divergence.ts"
import type { EventRef } from "./effective.ts"
import type { EntryId } from "./ledger.ts"
import type { Resolution } from "./resolution.ts"
import type { GameState } from "./state.ts"

/** What happened at an effective event in a replay (design section 8.7). */
export const ReplayOutcome = Schema.Enum({
  Applied: "applied",
  Refused: "refused",
  AfterError: "afterError",
})

/** Whether the setup gave replay an initial state (design section 8.7). */
export const ReplayResult = Schema.Enum({
  Replayed: "replayed",
  SetupRefused: "setupRefused",
})

/** One effective event with its step result, if reached (section 8.7). */
export type ReplayRow<Refusal> =
  | {
      readonly _tag: typeof ReplayOutcome.enums.Applied
      /** The effective event successfully applied to the game. */
      readonly event: EventRef
      /** The state immediately before applying the event. */
      readonly before: GameState
      /** The state immediately after applying the event. */
      readonly after: GameState
      /**
       * The scoring resolution for a batter or runner play, or none for other
       * events.
       */
      readonly resolution: Option.Option<Resolution>
    }
  | {
      readonly _tag: typeof ReplayOutcome.enums.Refused
      /** The first effective event that the step refused. */
      readonly event: EventRef
      /** The step's reason for refusing this event. */
      readonly inconsistency: Refusal
    }
  | {
      readonly _tag: typeof ReplayOutcome.enums.AfterError
      /**
       * The effective event replay did not attempt because an earlier event
       * was refused.
       */
      readonly event: EventRef
      /** The earlier event whose refusal stopped replay. */
      readonly refused: EventRef
    }

/** The replay, retaining every reference even on refusal (section 8.7). */
export type ReplayOf<SetupRefusal, Refusal> =
  | {
      readonly _tag: typeof ReplayResult.enums.Replayed
      /**
       * The derived state from the effective setup before replaying any
       * events.
       */
      readonly initial: GameState
      /**
       * One row per effective event in game order, empty when the game has no
       * events.
       */
      readonly rows: ReadonlyArray<ReplayRow<Refusal>>
      /**
       * Each applied marked event, in replay order, with its kind and rule
       * (T06g ruling 5). Empty when no applied event carries a mark; a
       * refused event and the events after it add nothing.
       */
      readonly divergences: ReadonlyArray<DivergenceEntry>
    }
  | {
      readonly _tag: typeof ReplayResult.enums.SetupRefused
      /** The reason the effective setup failed to produce an initial state. */
      readonly refusal: SetupRefusal
      /** The references replay could not attempt, in game order. */
      readonly events: ReadonlyArray<EventRef>
    }

/** The setup gave no state at any point (design section 8.7). */
export class StateOfRefusedSetup extends Data.TaggedError(
  "StateOfRefusedSetup",
)<{
  /** The original setup entry. */
  readonly setup: EntryId;
  /** The setup entry or correction in force when the setup was refused. */
  readonly version: EntryId
}> {}

/** No state exists from the refused event onward (design section 8.7). */
export class StateAfterRefusal extends Data.TaggedError("StateAfterRefusal")<{
  /** The requested event for which no state is available. */
  readonly event: EventRef
  /** The event whose refusal prevented the requested state. */
  readonly refused: EventRef
}> {}

/** The replay has no exact match for this reference (design section 8.7). */
export class EventNotReplayed extends Data.TaggedError("EventNotReplayed")<{
  /**
   * The requested event reference whose record, version and item together
   * matched no replay row.
   */
  readonly event: EventRef
}> {}

/** Why a state query cannot return a state (design section 8.7). */
export type NoStateAt =
  | StateOfRefusedSetup
  | StateAfterRefusal
  | EventNotReplayed
