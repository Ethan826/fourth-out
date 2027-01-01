import { Array as Arr, Effect, HashMap, Layer, Option, Ref } from "effect"
import { dirname, resolve } from "node:path"
import {
  DestinationInGameFolder, TextFileExists, TextFileMissing, TextFileNotPlain,
  TextFileNotUnicode, TextFiles,
} from "../domain/text-files.ts"
import { isUnicodeText } from "./game-text.ts"
import { checkCreateInput, checkReadPath } from "./text-file-input.ts"

/** Text files in a virtual filesystem rooted at the supplied directory. */
export const memoryTextFilesLayer = (
  current = "/",
  initial: Iterable<readonly [string, string]> = Arr.empty(),
  folders: ReadonlyArray<string> = Arr.empty(),
  reserved: Option.Option<string> = Option.none(),
) => Layer.effect(TextFiles, Effect.gen(function* () {
  const absolute = (path: string) => resolve("/", current, path)
  const entries = Arr.map(Arr.fromIterable(initial),
    ([path, text]): readonly [string, string] => [absolute(path), text],
  )
  const files = yield* Ref.make(HashMap.fromIterable(entries))
  const parents = Arr.map(Arr.append(folders, "."), absolute)
  const protectedFolder = Option.map(reserved, absolute)
  return TextFiles.of({
    read: (path) => read(files, parents, path, absolute(path)),
    create: (path, text) => create(
      files, path, text, absolute(path), parents, protectedFolder,
    ),
  })
}))

type Files = Ref.Ref<HashMap.HashMap<string, string>>

const read = Effect.fnUntraced(function* (
  files: Files, parents: ReadonlyArray<string>, path: string, absolute: string,
) {
  yield* checkReadPath(path)
  if (Arr.contains(parents, absolute)) {
    return yield* new TextFileNotPlain({ path })
  }
  const contents = yield* Ref.get(files)
  const text = yield* Effect.fromOption(HashMap.get(contents, absolute),
    () => new TextFileMissing({ path }),
  )
  if (path.endsWith("/")) return yield* new TextFileNotPlain({ path })
  if (!isUnicodeText(text)) return yield* new TextFileNotUnicode({ path })
  return text
})

const create = Effect.fnUntraced(function* (
  files: Files, path: string, text: string, absolute: string,
  parents: ReadonlyArray<string>, reserved: Option.Option<string>,
) {
  yield* checkCreateInput(path, text)
  const parent = dirname(absolute)
  if (Option.contains(reserved, parent)) {
    return yield* new DestinationInGameFolder({ path })
  }
  if (!Arr.contains(parents, parent)) {
    return yield* new TextFileMissing({ path })
  }
  if (Arr.contains(parents, absolute)) {
    return yield* new TextFileExists({ path })
  }
  const created = yield* Ref.modify(files, (contents) =>
    HashMap.has(contents, absolute)
      ? [false, contents]
      : [true, HashMap.set(contents, absolute, text)],
  )
  if (!created) return yield* new TextFileExists({ path })
})
