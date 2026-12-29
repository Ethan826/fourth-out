import { Data, Schema, type Array as Arr } from "effect"
import type { EventRef } from "./effective.ts"
import type { GameEvent } from "./events.ts"
import type { Counter, DeviceId, EntryId } from "./ledger.ts"

/** The three entry-boundary placements (design sections 5.4, 8.10). */
export const RecordPlace = Schema.Enum({
  End: "atEnd",
  Before: "beforeEntry",
  After: "afterEntry",
})

/** Where a record goes, at an entry boundary (design sections 5.4, 8.10). */
export type RecordPlace =
  | { readonly _tag: typeof RecordPlace.enums.End }
  | { readonly _tag: typeof RecordPlace.enums.Before;
    /** The existing entry before which the new record belongs. */
    readonly entry: EntryId
  }
  | { readonly _tag: typeof RecordPlace.enums.After;
    /** The existing entry after which the new record belongs. */
    readonly entry: EntryId
  }

/** A scorer's request to record events (design section 8.10). */
export interface RecordIntent {
  /** The nonempty sequence of events the scorer proposes to record. */
  readonly events: Arr.NonEmptyReadonlyArray<GameEvent>
  /**
   * The requested position for the sequence in game order at an entry
   * boundary.
   */
  readonly place: RecordPlace
}

/** The greatest counter leaves no safe successor (design section 5.1). */
export class CounterExhausted extends Data.TaggedError("CounterExhausted")<{
  /** The highest Lamport counter held when trying to assign a new entry. */
  readonly highest: Counter
}> {}

/** The scorer named an entry absent from the ledger (design section 8.10). */
export class EntryNotInLedger extends Data.TaggedError("EntryNotInLedger")<{
  /** The identifier the scorer supplied that the ledger does not contain. */
  readonly named: EntryId
}> {}

/** A replacement fails to complete one at-bat in its original half. */
export class AtBatLeftUnfinished extends Data.TaggedError(
  "AtBatLeftUnfinished",
)<{
  /** The entry identifier the scorer named, including an older version. */
  readonly named: EntryId
}> {}

/** The device has no undoable act in force (design section 6.5). */
export class NothingToUndo extends Data.TaggedError("NothingToUndo")<{
  /** The writing device for which there is no in-force undo candidate. */
  readonly device: DeviceId
}> {}

/** A record would follow an earlier refused event (design section 8.8). */
export class RecordAfterError extends Data.TaggedError("RecordAfterError")<{
  /**
   * The earlier event whose refusal would prevent the new events from
   * replaying.
   */
  readonly refused: EventRef
}> {}

/** The setup in force gives the record no state (design section 8.8). */
export class RecordAfterSetupRefused extends Data.TaggedError(
  "RecordAfterSetupRefused",
)<{
  /** The original setup entry. */
  readonly setup: EntryId;
  /**
   * The setup entry or correction in force that failed to yield an initial
   * state.
   */
  readonly version: EntryId
}> {}
