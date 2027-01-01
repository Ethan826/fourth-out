import { Array as Arr, Effect, Option, Result, String } from "effect"
import {
  closeSync, constants, fstatSync, fsyncSync, linkSync, openSync,
  readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync,
} from "node:fs"
import type { FileCalls } from "./file-calls.ts"
import { decodeUtf8 } from "./game-text.ts"
import { entryStatus } from "./node-entry.ts"
import { FileCallFailed, fileCall } from "./runtime-failure.ts"

/** Binds the exact POSIX file calls to a single locked folder. */
export const nodeFileCalls = (folder: string): FileCalls<number> => ({
  plainNames: plainNames(folder),
  reserve: (name) => fileCall(() =>
    openSync(inFolder(folder, name), temporaryFlags, ownerReadWrite),
  ),
  write: (handle, bytes) => fileCall(() => { writeFileSync(handle, bytes) }),
  flushFile: flush,
  close,
  read: (name) => readPlain(inFolder(folder, name)),
  link: (temporary, name) => fileCall(() => {
    linkSync(inFolder(folder, temporary), inFolder(folder, name))
  }),
  rename: (temporary, name) => fileCall(() => {
    renameSync(inFolder(folder, temporary), inFolder(folder, name))
  }),
  flushFolder: useHandle(folder, directoryFlags, flush),
  remove: (temporary) => fileCall(() => {
    unlinkSync(inFolder(folder, temporary))
  }),
})

const plainNames = Effect.fn("plainNames")(function* (folder: string) {
  const entries = yield* fileCall(() =>
    readdirSync(folder, { encoding: "buffer" }),
  )
  const names = Arr.getSomes(Arr.map(entries, (entry) =>
    Result.getSuccess(decodeUtf8(entry)),
  ))
  return yield* Effect.filter(names, (name) =>
    isStillPlain(inFolder(folder, name)),
  )
})

const isStillPlain = (path: string) =>
  Effect.map(entryStatus(path), Option.exists((stats) => stats.isFile()))

const readPlain = Effect.fn("readPlain")(function* (path: string) {
  const entry = yield* entryStatus(path)
  const stats = yield* Effect.fromOption(entry, missingEntry)
  yield* requirePlain(stats.isFile())
  return yield* useHandle(path, readFlags, readOpenedPlain)
})

/** Follows links and reads only a plain file, even after a lookup race. */
export const readFollowingLinks = Effect.fn("readTextFile")(function* (
  path: string,
) {
  const stats = yield* fileCall(() => statSync(path))
  yield* requirePlain(stats.isFile())
  return yield* useHandle(path, followedReadFlags, readOpenedPlain)
})

const missingEntry = () => new FileCallFailed({
  code: Option.some("ENOENT"), detail: "The entry is missing",
})

const readOpenedPlain = Effect.fn("readOpenedPlain")(function* (
  handle: number,
) {
  const regular = yield* fileCall(() => fstatSync(handle).isFile())
  yield* requirePlain(regular)
  return yield* fileCall(() => readFileSync(handle))
})

const requirePlain = (regular: boolean) => regular ? Effect.void : Effect.fail(
  new FileCallFailed({
    code: Option.some("ELOOP"), detail: "The entry is not a plain file",
  }),
)

const useHandle = <A>(
  path: string,
  flags: number,
  use: (handle: number) => Effect.Effect<A, FileCallFailed>,
) =>
  Effect.acquireUseRelease(
    fileCall(() => openSync(path, flags)),
    use,
    (handle) => close(handle).pipe(Effect.ignore({ log: true })),
  )

const inFolder = (folder: string, name: string) =>
  String.ReducerConcat.combineAll([folder, "/", name])
const flush = (handle: number) => fileCall(() => { fsyncSync(handle) })
const close = (handle: number) => fileCall(() => { closeSync(handle) })
const readFlags =
  constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
const followedReadFlags = constants.O_RDONLY | constants.O_NONBLOCK
const directoryFlags = constants.O_RDONLY | constants.O_DIRECTORY
const temporaryFlags =
  constants.O_CREAT | constants.O_EXCL |
  constants.O_WRONLY | constants.O_NOFOLLOW
const ownerReadWrite = 0o600
