import { expect, it } from "@effect/vitest"
import { Effect, Result } from "effect"
import { GameId } from "../../src/domain/game.ts"
import { DeviceId } from "../../src/domain/ledger.ts"
import { RandomIds, RandomIdsUnavailable } from "../../src/domain/random-ids.ts"
import { randomIdsLayer } from "../../src/runtime/identifiers.ts"
import { fixedRandomIds } from "./fixed-ids.ts"

it.effect("encodes the exact injected bytes and requests sixteen bytes per identifier", () => {
  const requests: Array<number> = []
  const bytes = [
    Uint8Array.of(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15),
    Uint8Array.of(255, 254, 253, 252, 251, 250, 249, 248, 247, 246, 245, 244, 243, 242, 241, 240),
  ]
  return Effect.gen(function* () {
    const ids = yield* RandomIds
    expect(yield* ids.game).toBe("000102030405060708090a0b0c0d0e0f")
    expect(yield* ids.opening).toBe("fffefdfcfbfaf9f8f7f6f5f4f3f2f1f0")
    expect(requests).toEqual([16, 16])
  }).pipe(Effect.provide(randomIdsLayer((count) => Effect.sync(() => {
    requests.push(count)
    return bytes.shift() ?? new Uint8Array()
  }))))
})

it.effect("makes independent lowercase hex identifiers with the real byte source", () =>
  Effect.gen(function* () {
    const ids = yield* RandomIds
    const game = yield* ids.game
    const opening = yield* ids.opening
    expect(game).toMatch(/^[0-9a-f]{32}$/u)
    expect(opening).toMatch(/^[0-9a-f]{32}$/u)
    expect(game).not.toBe(opening)
  }).pipe(Effect.provide(randomIdsLayer())),
)

it.effect("refuses a source that did not return the requested count", () =>
  Effect.gen(function* () {
    const ids = yield* RandomIds
    expect(yield* Effect.result(ids.game)).toMatchObject({ failure: { _tag: "RandomIdsUnavailable" } })
  }).pipe(Effect.provide(randomIdsLayer(() => Effect.succeed(Uint8Array.of(1))))),
)

it.effect("the fixed test layer consumes separate lists and reports exhaustion", () =>
  Effect.gen(function* () {
    const ids = yield* RandomIds
    expect(yield* ids.opening).toBe("opening-one")
    expect(yield* ids.game).toBe("game-one")
    expect(yield* ids.game).toBe("game-two")
    expect(yield* Effect.result(ids.game)).toEqual(
      Result.fail(new RandomIdsUnavailable({ detail: "The fixed identifier list is empty" })),
    )
  }).pipe(Effect.provide(fixedRandomIds([GameId.make("game-one"), GameId.make("game-two")], [DeviceId.make("opening-one")]))),
)
