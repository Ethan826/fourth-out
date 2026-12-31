import { Effect, Result } from "effect"
import { Buffer } from "node:buffer"
import { TextDecoder, TextEncoder } from "node:util"
import { GameFileNotText, GameTextNotUnicode } from "../domain/game-file-errors.ts"
import type { GameFileName } from "../domain/game-files.ts"

/** Checks whether UTF-8 can represent this text exactly, refusing a lone surrogate. */
export const checkGameText = (name: GameFileName, text: string): Effect.Effect<void, GameTextNotUnicode> =>
  loneSurrogate.test(text) ? Effect.fail(new GameTextNotUnicode({ name })) : Effect.void

/** Encodes game text to exact bytes, refusing a lone surrogate before any file call. */
export const encodeGameText = Effect.fn("encodeGameText")(function* (name: GameFileName, text: string) {
  yield* checkGameText(name, text)
  return encoder.encode(text)
})

/** Reads strict UTF-8, preserving a leading U+FEFF and refusing any malformed bytes. */
export const decodeGameText = (name: GameFileName, bytes: Uint8Array): Effect.Effect<string, GameFileNotText> =>
  Effect.fromResult(decodeUtf8(bytes)).pipe(Effect.mapError(() => new GameFileNotText({ name })))

/** Decodes exact UTF-8 for disk names or content, failing on an invalid byte sequence. */
export const decodeUtf8 = (bytes: Uint8Array): Result.Result<string, unknown> =>
  Result.try({ try: () => decoder.decode(bytes), catch: (failure) => failure })

/** Compares all bytes without decoding, including length and any byte-order mark. */
export const sameBytes = (left: Uint8Array, right: Uint8Array): boolean =>
  Buffer.compare(left, right) === 0

// Unicode-mode matching sees an intact surrogate pair as one code point.
const loneSurrogate = /[\uD800-\uDFFF]/u
const encoder = new TextEncoder()
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
