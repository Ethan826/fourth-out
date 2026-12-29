import type { EventRef } from "./effective.ts"
import type { GameEventKind } from "./events.ts"
import type { PlayerId } from "./players.ts"

/** The event kinds whose batter is assigned by replay and can change. */
export type TrackedBatterEvent =
  | typeof GameEventKind.enums.Pitch
  | typeof GameEventKind.enums.PickoffThrow
  | typeof GameEventKind.enums.RunnerPlay
  | typeof GameEventKind.enums.ObservedCount

/** An existing event whose last known batter changes under a proposed act. */
export interface BatterMove {
  /** The original record, exact version and item of the moved event. */
  readonly event: EventRef
  /** The kind of event that gains a different batter. */
  readonly kind: TrackedBatterEvent
  /** The last player up when replay previously applied the event. */
  readonly from: PlayerId
  /** The player up when the proposed replay applies the event. */
  readonly to: PlayerId
}
