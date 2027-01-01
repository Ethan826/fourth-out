import { Effect, String } from "effect"
import {
  TextFileMissing, TextFileNotPlain, TextFileNotUnicode,
} from "../domain/text-files.ts"
import { isUnicodeText } from "./game-text.ts"

/** Check Unicode and whether a path supplies a name. */
export const checkReadPath = (path: string) => {
  if (path === String.empty) return Effect.fail(new TextFileMissing({ path }))
  return checkUnicode(path, path)
}

/** Refuse paths ending in a separator and input with lone surrogates. */
export const checkCreateInput = Effect.fnUntraced(function* (
  path: string, text: string,
) {
  yield* checkReadPath(path)
  if (path.endsWith("/")) return yield* new TextFileNotPlain({ path })
  yield* checkUnicode(path, text)
})

const checkUnicode = (path: string, text: string) =>
  isUnicodeText(text) ? Effect.void : Effect.fail(
    new TextFileNotUnicode({ path }),
  )
