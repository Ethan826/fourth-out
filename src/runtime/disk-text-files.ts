import { Effect, Layer, Match, Option } from "effect"
import { statSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname } from "node:path"
import { TextEncoder } from "node:util"
import {
  DestinationInGameFolder, TextFileExists, TextFileFailed, TextFileMissing,
  TextFileNotPlain, TextFileNotUnicode, TextFileUncertain, TextFiles,
} from "../domain/text-files.ts"
import { createOnDisk } from "./disk-saves.ts"
import type { FileCalls } from "./file-calls.ts"
import { decodeUtf8 } from "./game-text.ts"
import { systemBytes, type SecureBytes } from "./identifiers.ts"
import { nodeFileCalls, readFollowingLinks } from "./node-files.ts"
import {
  fileCall, hasFileCode, type FileCallFailed,
} from "./runtime-failure.ts"
import { checkCreateInput, checkReadPath } from "./text-file-input.ts"

/** The home directory reported by the host. */
export const homeFolder = Effect.sync(homedir)

/** Text files on disk, optionally reserving one resolved game folder. */
export const diskTextFilesLayer = (
  reserved: Option.Option<string> = Option.none(),
) => Layer.succeed(TextFiles, diskTextFiles(nodeFileCalls, systemBytes,
  reserved))

/** Bind the storage calls, including injectable publication steps. */
export const diskTextFiles = <Handle>(
  callsFor: (parent: string) => FileCalls<Handle>,
  bytes: SecureBytes, reserved: Option.Option<string>,
) => TextFiles.of({
  read,
  create: (path, text) => Effect.uninterruptible(
    create(callsFor, bytes, reserved, path, text),
  ),
})

const read = Effect.fn("readOutsideText")(function* (path: string) {
  yield* checkReadPath(path)
  const bytes = yield* readFollowingLinks(path).pipe(
    Effect.mapError(pathFailure(path)),
  )
  return yield* Effect.fromResult(decodeUtf8(bytes)).pipe(
    Effect.mapError(() => new TextFileNotUnicode({ path })),
  )
})

const create = Effect.fn("createOutsideText")(function* <Handle>(
  callsFor: (parent: string) => FileCalls<Handle>,
  bytes: SecureBytes, reserved: Option.Option<string>,
  path: string, text: string,
) {
  yield* checkCreateInput(path, text)
  const parent = yield* parentOf(path)
  yield* checkDestination(reserved, parent, path)
  yield* createOnDisk(
    callsFor(parent), bytes, basename(path), encoder.encode(text),
  ).pipe(Effect.mapError(publishFailure(path)))
})

const parentOf = Effect.fnUntraced(function* (path: string) {
  const parent = dirname(path)
  const directory = yield* fileCall(() => statSync(parent).isDirectory())
    .pipe(Effect.mapError(pathFailure(path)))
  if (!directory) return yield* new TextFileNotPlain({ path })
  return parent
})

const checkDestination = (
  reserved: Option.Option<string>, parent: string, path: string,
) => Option.match(reserved, {
  onNone: () => Effect.void,
  onSome: (folder) => checkFolderIdentity(folder, parent, path),
})

const checkFolderIdentity = Effect.fnUntraced(function* (
  folder: string, parent: string, path: string,
) {
  const blocked = yield* fileCall(() => sameDirectory(folder, parent)).pipe(
    Effect.mapError(pathFailure(path)),
  )
  if (blocked) return yield* new DestinationInGameFolder({ path })
})

const sameDirectory = (folder: string, parent: string): boolean => {
  // stat follows links and keeps the filesystem's interpretation of "..".
  const game = statSync(folder, { bigint: true })
  const output = statSync(parent, { bigint: true })
  return game.dev === output.dev && game.ino === output.ino
}

const pathFailure = (path: string) => (failure: FileCallFailed) => {
  if (hasFileCode(failure, "ENOENT")) return new TextFileMissing({ path })
  if (hasFileCode(failure, "ELOOP") || hasFileCode(failure, "ENOTDIR")) {
    return new TextFileNotPlain({ path })
  }
  return new TextFileFailed({ path, detail: failure.detail })
}

type CreateFailure = Effect.Error<ReturnType<typeof createOnDisk>>

const publishFailure = (path: string) => (failure: CreateFailure) =>
  Match.valueTags(failure, {
    GameFileExists: () => new TextFileExists({ path }),
    GameFileFailed: ({ detail }) => new TextFileFailed({ path, detail }),
    GameFileUncertain: ({ detail }) => new TextFileUncertain({ path, detail }),
  })

const encoder = new TextEncoder()
