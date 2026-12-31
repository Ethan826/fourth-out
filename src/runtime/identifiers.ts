import { Effect, Layer, Schema } from "effect"
import * as Hex from "effect/encoding/Hex"
import { randomBytes } from "node:crypto"
import { GameId } from "../domain/game.ts"
import { DeviceId } from "../domain/ledger.ts"
import { RandomIds, RandomIdsUnavailable } from "../domain/random-ids.ts"
import { fileCall } from "./runtime-failure.ts"

/** An injectable secure byte source, asked for an exact count on each call. */
export type SecureBytes =
  (count: number) => Effect.Effect<Uint8Array, RandomIdsUnavailable>

/** Gets the requested secure bytes or reports a system source failure. */
export const systemBytes: SecureBytes = (count) =>
  fileCall(() => randomBytes(count)).pipe(
    Effect.mapError(({ detail }) => new RandomIdsUnavailable({ detail })),
  )

/** Encodes exactly 16 secure bytes as 32 lowercase hex digits. */
export const randomHex = Effect.fn("randomHex")(function* (bytes: SecureBytes) {
  const random = yield* bytes(identifierBytes)
  if (random.byteLength !== identifierBytes) {
    return yield* new RandomIdsUnavailable({
      detail: "The source returned a byte count other than sixteen",
    })
  }
  return Hex.encode(random)
})

/** Generates fresh 16-byte IDs, using the system source by default. */
export const randomIdsLayer = (bytes: SecureBytes = systemBytes) =>
  Layer.succeed(RandomIds, RandomIds.of({
    game: identifier(bytes, decodeGameId),
    opening: identifier(bytes, decodeDeviceId),
  }))

const identifier = Effect.fnUntraced(function* <A>(
  bytes: SecureBytes,
  decode: (text: string) => Effect.Effect<A, Schema.SchemaError>,
) {
  const text = yield* randomHex(bytes)
  return yield* decode(text).pipe(
    Effect.mapError(() => new RandomIdsUnavailable({
      detail: "The generated identifier did not decode",
    })),
  )
})

const identifierBytes = 16
const decodeGameId = Schema.decodeUnknownEffect(GameId)
const decodeDeviceId = Schema.decodeUnknownEffect(DeviceId)
