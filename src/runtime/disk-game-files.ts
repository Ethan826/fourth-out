import { Array as Arr, Effect, Layer, Order, Schema } from "effect"
import { FolderLock } from "../domain/folder-lock.ts"
import {
  GameFileFailed, GameFileMissing, GameFileNotPlain, GameFileOperation,
} from "../domain/game-file-errors.ts"
import { GameFileName, GameFiles } from "../domain/game-files.ts"
import { cleanTemporaryFiles, createOnDisk, replaceOnDisk } from "./disk-saves.ts"
import type { FileCalls } from "./file-calls.ts"
import { decodeGameText, encodeGameText } from "./game-text.ts"
import { systemBytes, type SecureBytes } from "./identifiers.ts"
import { nodeFileCalls } from "./node-files.ts"
import { hasFileCode, type FileCallFailed } from "./runtime-failure.ts"

/** Builds disk storage for the held folder, cleaning leftover temporary files after lock acquisition. */
export const diskGameFilesLayer = Layer.effect(GameFiles, Effect.gen(function* () {
  const lock = yield* FolderLock
  return yield* diskGameFiles(nodeFileCalls(lock.folder), systemBytes)
}))

/** Runs disk storage over supplied calls and random bytes, requiring a held folder and its shared write permit. */
export const diskGameFiles = Effect.fn("diskGameFiles")(function* <Handle>(
  calls: FileCalls<Handle>, bytes: SecureBytes,
) {
  const { writes } = yield* FolderLock
  yield* writes.withPermit(cleanTemporaryFiles(calls))
  return GameFiles.of({
    list: list(calls),
    read: (name) => read(calls, name),
    create: (name, text) => writes.withPermit(Effect.uninterruptible(create(calls, bytes, name, text))),
    replace: (name, before, after) =>
      writes.withPermit(Effect.uninterruptible(replace(calls, bytes, name, before, after))),
  })
})

const list = Effect.fn("runtime.games.list")(function* <Handle>(calls: FileCalls<Handle>) {
  const names = yield* calls.plainNames.pipe(Effect.mapError(({ detail }) =>
    new GameFileFailed({ operation: GameFileOperation.enums.List, detail }),
  ))
  return Arr.sort(Arr.getSomes(Arr.map(names, (name) => decodeName(name))), Order.String)
})

const read = Effect.fn("runtime.games.read")(function* <Handle>(calls: FileCalls<Handle>, name: GameFileName) {
  const bytes = yield* calls.read(name).pipe(Effect.mapError(readFailed(name)))
  return yield* decodeGameText(name, bytes)
})

const create = Effect.fn("createGameFile")(function* <Handle>(
  calls: FileCalls<Handle>, bytes: SecureBytes, name: GameFileName, text: string,
) {
  const encoded = yield* encodeGameText(name, text)
  yield* createOnDisk(calls, bytes, name, encoded)
})

const replace = Effect.fn("replaceGameFile")(function* <Handle>(
  calls: FileCalls<Handle>, bytes: SecureBytes, name: GameFileName, before: string, after: string,
) {
  const previous = yield* encodeGameText(name, before)
  const next = yield* encodeGameText(name, after)
  yield* replaceOnDisk(calls, bytes, name, previous, next)
})

const readFailed = (name: GameFileName) => (failure: FileCallFailed) => {
  if (hasFileCode(failure, "ENOENT")) return new GameFileMissing({ name })
  if (hasFileCode(failure, "ELOOP")) return new GameFileNotPlain({ name })
  return new GameFileFailed({ operation: GameFileOperation.enums.Read, detail: failure.detail })
}

const decodeName = Schema.decodeUnknownOption(GameFileName)
