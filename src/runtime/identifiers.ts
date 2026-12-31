import { Effect, Layer, Schema } from "effect"
import * as Hex from "effect/encoding/Hex"
import { randomBytes } from "node:crypto"
import { GameId } from "../domain/game.ts"
import { DeviceId } from "../domain/ledger.ts"
import { RandomIds, RandomIdsUnavailable } from "../domain/random-ids.ts"
import { fileCall } from "./runtime-failure.ts"

/** An injectable secure byte source, asked for an exact count on each call. */
export type SecureBytes = (count: number) => Effect.Effect<Uint8Array, RandomIdsUnavailable>

/** Secure random bytes from the operating system, with source failures typed. */
export const systemBytes: SecureBytes = (count) => fileCall(() => randomBytes(count)).pipe(
  Effect.mapError(({ detail }) => new RandomIdsUnavailable({ detail })),
)

/** Gets sixteen bytes and returns their 32 lowercase hex digits, for identifiers and temporary names. */
export const randomHex = Effect.fn("randomHex")(function* (bytes: SecureBytes) {
  const random = yield* bytes(identifierBytes)
  if (random.byteLength !== identifierBytes) {
    return yield* new RandomIdsUnavailable({ detail: "The source returned a byte count other than sixteen" })
  }
  return Hex.encode(random)
})

/** Builds independent game and opening generators. The default is the system's secure byte source. */
export const randomIdsLayer = (bytes: SecureBytes = systemBytes) => Layer.succeed(RandomIds, RandomIds.of({
  game: identifier(bytes, decodeGameId),
  opening: identifier(bytes, decodeDeviceId),
}))

const identifier = Effect.fnUntraced(function* <A>(
  bytes: SecureBytes,
  decode: (text: string) => Effect.Effect<A, Schema.SchemaError>,
) {
  const text = yield* randomHex(bytes)
  return yield* decode(text).pipe(
    Effect.mapError(() => new RandomIdsUnavailable({ detail: "The generated identifier did not decode" })),
  )
})

const identifierBytes = 16
const decodeGameId = Schema.decodeUnknownEffect(GameId)
const decodeDeviceId = Schema.decodeUnknownEffect(DeviceId)
