import { Context, Data, type Effect } from "effect"
import type { GameId } from "./game.ts"
import type { DeviceId } from "./ledger.ts"

/** The secure byte source failed or returned a byte count other than the one requested. */
export class RandomIdsUnavailable extends Data.TaggedError("RandomIdsUnavailable")<{
  /** The source failure or incorrect byte count. */
  readonly detail: string
}> {}

/** Independent 16-byte identifiers encoded as 32 lowercase hexadecimal characters. */
export interface RandomIdSource {
  /** Generates the identifier for a new game each time it runs. */
  readonly game: Effect.Effect<GameId, RandomIdsUnavailable>
  /** Generates a fresh device identifier each time a game is opened. */
  readonly opening: Effect.Effect<DeviceId, RandomIdsUnavailable>
}

/** Capability for new game and opening identifiers from secure random bytes. */
export class RandomIds extends Context.Service<RandomIds, RandomIdSource>()("fourth-out/domain/RandomIds") {}
