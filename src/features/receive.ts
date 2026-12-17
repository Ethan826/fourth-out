import { Array as Arr, Data, Result } from "effect"
import type { GameId } from "../domain/game.ts"
import type { Game, GameEntry } from "../domain/game-ledger.ts"
import { foldLedger, type Diagnostic } from "./fold.ts"

/** The incoming ledger failed its own fold (sections 6.9 and 11.3). */
export class ReceivedDoesNotFold extends Data.TaggedError(
  "ReceivedDoesNotFold",
)<{
  /** All incoming fold refusals, in canonical order (section 6.9). */
  readonly refusals: Diagnostic
}> {}

/** The nonempty local ledger failed its own fold (sections 6.9 and 11.3). */
export class LocalDoesNotFold extends Data.TaggedError("LocalDoesNotFold")<{
  /** All local fold refusals, in canonical order (section 6.9). */
  readonly refusals: Diagnostic
}> {}

/** The two ledgers name different games (sections 6.9 and 11.3). */
export class DifferentGames extends Data.TaggedError("DifferentGames")<{
  /** The nonempty identifier from the local setup act (section 5.2). */
  readonly local: GameId
  /** The nonempty identifier from the received setup act (section 5.2). */
  readonly received: GameId
}> {}

/** Both ledgers fold alone, but their union fails (section 11.3). */
export class LedgersDoNotJoin extends Data.TaggedError("LedgersDoNotJoin")<{
  /** All refusals of the union, in canonical order (section 6.9). */
  readonly refusals: Diagnostic
}> {}

/** The first failed check while receiving a ledger (section 11.3). */
export type ReceiveRefusal =
  | ReceivedDoesNotFold
  | LocalDoesNotFold
  | DifferentGames
  | LedgersDoNotJoin

/**
 * Fold the union of two copies of one game (sections 5.5 and 11.3).
 * Read each finite collection once, received first. Take a valid incoming
 * ledger directly when local is empty. The canonical entries are what to store.
 */
export const receive = (
  local: Iterable<GameEntry>,
  received: Iterable<GameEntry>,
): Result.Result<Game, ReceiveRefusal> =>
  Result.gen(function* () {
    const incoming = yield* Result.mapError(foldLedger(received),
      (refusals) => new ReceivedDoesNotFold({ refusals }))
    const held = [...local]
    if (Arr.isReadonlyArrayEmpty(held)) return incoming
    const existing = yield* Result.mapError(foldLedger(held),
      (refusals) => new LocalDoesNotFold({ refusals }))
    return yield* join(existing, incoming)
  })

/** Join canonical entries only after both ledgers fold (section 11.3). */
const join = (
  local: Game,
  received: Game,
): Result.Result<Game, DifferentGames | LedgersDoNotJoin> =>
  Result.gen(function* () {
    const localId = local.setup.game
    const receivedId = received.setup.game
    if (localId !== receivedId) {
      return yield* Result.fail(new DifferentGames({
        local: localId, received: receivedId,
      }))
    }
    const entries = Arr.appendAll(local.entries, received.entries)
    return yield* Result.mapError(foldLedger(entries),
      (refusals) => new LedgersDoNotJoin({ refusals }))
  })
