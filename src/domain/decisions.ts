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
  | { readonly _tag: typeof RecordPlace.enums.Before; readonly entry: EntryId }
  | { readonly _tag: typeof RecordPlace.enums.After; readonly entry: EntryId }

/** The typed events and their place in game order (design section 8.10). */
export interface RecordIntent {
  readonly events: Arr.NonEmptyReadonlyArray<GameEvent>
  readonly place: RecordPlace
}

/** The greatest counter leaves no safe successor (design section 5.1). */
export class CounterExhausted extends Data.TaggedError("CounterExhausted")<{
  readonly highest: Counter
}> {}

/** The scorer named an entry absent from the ledger (design section 8.10). */
export class EntryNotInLedger extends Data.TaggedError("EntryNotInLedger")<{
  readonly named: EntryId
}> {}

/** The device has no undoable act in force (design section 6.5). */
export class NothingToUndo extends Data.TaggedError("NothingToUndo")<{
  readonly device: DeviceId
}> {}

/** A record would follow an earlier refused event (design section 8.8). */
export class RecordAfterError extends Data.TaggedError("RecordAfterError")<{
  readonly refused: EventRef
}> {}

/** The setup in force gives the record no state (design section 8.8). */
export class RecordAfterSetupRefused extends Data.TaggedError(
  "RecordAfterSetupRefused",
)<{ readonly setup: EntryId; readonly version: EntryId }> {}
