import { Effect, Result } from "effect"
import { Buffer } from "node:buffer"
import { TextDecoder, TextEncoder } from "node:util"
import {
  GameFileNotText, GameTextNotUnicode,
} from "../domain/game-file-errors.ts"
import type { GameFileName } from "../domain/game-files.ts"

/** Refuses lone surrogates so UTF-8 represents the text exactly. */
export const checkGameText = (
  name: GameFileName, text: string,
): Effect.Effect<void, GameTextNotUnicode> =>
  !isUnicodeText(text)
    ? Effect.fail(new GameTextNotUnicode({ name }))
    : Effect.void

/** Encodes exact UTF-8, refusing lone surrogates before any file call. */
export const encodeGameText = Effect.fn("encodeGameText")(
  function* (name: GameFileName, text: string) {
    yield* checkGameText(name, text)
    return encoder.encode(text)
  },
)

/** Reads strict UTF-8, preserving a leading U+FEFF and refusing bad bytes. */
export const decodeGameText = (
  name: GameFileName, bytes: Uint8Array,
): Effect.Effect<string, GameFileNotText> =>
  Effect.fromResult(decodeUtf8(bytes)).pipe(
    Effect.mapError(() => new GameFileNotText({ name })),
  )

/** Decodes disk names or content as strict UTF-8, keeping a leading mark. */
export const decodeUtf8 = (bytes: Uint8Array): Result.Result<string, unknown> =>
  Result.try({ try: () => decoder.decode(bytes), catch: (failure) => failure })

/** Compares bytes exactly, including length and any byte-order mark. */
export const sameBytes = (left: Uint8Array, right: Uint8Array): boolean =>
  Buffer.compare(left, right) === 0

// Unicode-mode matching sees an intact surrogate pair as one code point.
const loneSurrogate = /[\uD800-\uDFFF]/u
/** Whether UTF-8 can represent the string without replacing a surrogate. */
export const isUnicodeText = (text: string): boolean =>
  !loneSurrogate.test(text)

const encoder = new TextEncoder()
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
