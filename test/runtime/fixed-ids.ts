import { Array as Arr, Effect, Layer, Ref } from "effect"
import type { GameId } from "../../src/domain/game.ts"
import type { DeviceId } from "../../src/domain/ledger.ts"
import { RandomIds, RandomIdsUnavailable } from "../../src/domain/random-ids.ts"

export const fixedRandomIds = (games: ReadonlyArray<GameId>, openings: ReadonlyArray<DeviceId>) =>
  Layer.effect(RandomIds, Effect.gen(function* () {
    const gameIds = yield* Ref.make(games)
    const openingIds = yield* Ref.make(openings)
    return RandomIds.of({ game: next(gameIds), opening: next(openingIds) })
  }))

const next = Effect.fnUntraced(function* <A>(remaining: Ref.Ref<ReadonlyArray<A>>) {
  const value = yield* Ref.modify(remaining, (ids) => [Arr.head(ids), Arr.drop(ids, 1)])
  return yield* Effect.fromOption(value, () => new RandomIdsUnavailable({ detail: "The fixed identifier list is empty" }))
})
