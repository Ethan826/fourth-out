import { Data, Schema, type Option } from "effect"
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
      readonly event: EventRef
      readonly before: GameState
      readonly after: GameState
      readonly resolution: Option.Option<Resolution>
    }
  | {
      readonly _tag: typeof ReplayOutcome.enums.Refused
      readonly event: EventRef
      readonly inconsistency: Refusal
    }
  | {
      readonly _tag: typeof ReplayOutcome.enums.AfterError
      readonly event: EventRef
      readonly refused: EventRef
    }

/** The replay, retaining every reference even on refusal (section 8.7). */
export type ReplayOf<SetupRefusal, Refusal> =
  | {
      readonly _tag: typeof ReplayResult.enums.Replayed
      readonly initial: GameState
      readonly rows: ReadonlyArray<ReplayRow<Refusal>>
    }
  | {
      readonly _tag: typeof ReplayResult.enums.SetupRefused
      readonly refusal: SetupRefusal
      readonly events: ReadonlyArray<EventRef>
    }

/** The setup gave no state at any point (design section 8.7). */
export class StateOfRefusedSetup extends Data.TaggedError(
  "StateOfRefusedSetup",
)<{ readonly setup: EntryId; readonly version: EntryId }> {}

/** No state exists from the refused event onward (design section 8.7). */
export class StateAfterRefusal extends Data.TaggedError("StateAfterRefusal")<{
  readonly event: EventRef
  readonly refused: EventRef
}> {}

/** The replay has no exact match for this reference (design section 8.7). */
export class EventNotReplayed extends Data.TaggedError("EventNotReplayed")<{
  readonly event: EventRef
}> {}

/** Why a state query cannot return a state (design section 8.7). */
export type NoStateAt =
  | StateOfRefusedSetup
  | StateAfterRefusal
  | EventNotReplayed
