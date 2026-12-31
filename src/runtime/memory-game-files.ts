import {
  Array as Arr, Effect, HashMap, Layer, Option, Order, Ref,
} from "effect"
import {
  GameFileChanged, GameFileExists, GameFileMissing,
} from "../domain/game-file-errors.ts"
import { GameFiles, type GameFileName } from "../domain/game-files.ts"
import { checkGameText } from "./game-text.ts"

/** An empty store with exact names and atomic replacement of valid text. */
export const memoryGameFilesLayer = Layer.effect(
  GameFiles,
  Effect.gen(function* () {
    const files = yield* Ref.make(HashMap.empty<GameFileName, string>())
    return GameFiles.of({
      list: Effect.map(Ref.get(files), (contents) =>
        Arr.sort(HashMap.keys(contents), Order.String),
      ),
      read: (name) => read(files, name),
      create: (name, text) => create(files, name, text),
      replace: (name, before, after) => replace(files, name, before, after),
    })
  }),
)

type Files = Ref.Ref<HashMap.HashMap<GameFileName, string>>

const read = Effect.fn("readMemoryGameFile")(function* (
  files: Files, name: GameFileName,
) {
  const contents = yield* Ref.get(files)
  return yield* Effect.fromOption(
    HashMap.get(contents, name), () => new GameFileMissing({ name }),
  )
})

const create = Effect.fn("createMemoryGameFile")(function* (
  files: Files, name: GameFileName, text: string,
) {
  yield* checkGameText(name, text)
  const created = yield* Ref.modify(files, (contents) =>
    HashMap.has(contents, name)
      ? [false, contents]
      : [true, HashMap.set(contents, name, text)],
  )
  if (!created) return yield* new GameFileExists({ name })
})

const replace = Effect.fn("replaceMemoryGameFile")(function* (
  files: Files, name: GameFileName, before: string, after: string,
) {
  yield* checkGameText(name, before)
  yield* checkGameText(name, after)
  const replaced = yield* Ref.modify(files, (contents) =>
    Option.contains(HashMap.get(contents, name), before)
      ? [true, HashMap.set(contents, name, after)]
      : [false, contents],
  )
  if (!replaced) return yield* new GameFileChanged({ name })
})
