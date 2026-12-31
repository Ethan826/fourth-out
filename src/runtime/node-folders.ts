import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as String from "effect/String"
import { lstatSync, mkdirSync, realpathSync, statSync, type EntryStats } from "node:fs"
import { FileCallFailed, fileCall, hasFileCode } from "./runtime-failure.ts"

/** The canonical location and exact filesystem identity of an opened folder. */
export interface FolderIdentity {
  /** Absolute path after following directory aliases. */
  readonly path: string
  /** Device and inode joined for the process-local lock registry. */
  readonly identity: string
}

/** Creates missing parents and opens an existing folder by its canonical path and identity. */
export const openGameFolder = Effect.fn("openGameFolder")(function* (folder: string) {
  yield* fileCall(() => mkdirSync(folder, { recursive: true }))
  const path = yield* fileCall(() => realpathSync(folder))
  const stats = yield* fileCall(() => statSync(path, { bigint: true }))
  if (!stats.isDirectory()) {
    return yield* new FileCallFailed({ code: Option.none(), detail: "The path is not a folder" })
  }
  const location: FolderIdentity = { path, identity: Arr.join([stats.dev.toString(), stats.ino.toString()], ":") }
  return location
})

/** Refuses nonplain lock entries and existing SQLite sidecars that SQLite could modify during recovery. */
export const checkLockEntry = Effect.fn("checkLockEntry")(function* (path: string) {
  const entry = yield* status(path)
  const regular = Option.match(entry, {
    onNone: () => true,
    onSome: (stats) => stats.isFile() && stats.nlink === 1,
  })
  if (!regular) {
    return yield* new FileCallFailed({ code: Option.none(), detail: "The lock entry must be a plain file with one name" })
  }
  yield* Effect.forEach(sidecars, (suffix) => refuseSidecar(path, suffix), { discard: true })
})

const status = (path: string) => fileCall(() => Option.some(lstatSync(path))).pipe(
  Effect.catchIf((failure) => hasFileCode(failure, "ENOENT"), () => Effect.succeed(Option.none<EntryStats>())),
)

const refuseSidecar = Effect.fnUntraced(function* (path: string, suffix: string) {
  const entry = yield* status(String.ReducerConcat.combineAll([path, suffix]))
  if (Option.isSome(entry)) {
    return yield* new FileCallFailed({ code: Option.none(), detail: "A SQLite sidecar occupies a lock path" })
  }
})

const sidecars = ["-journal", "-wal", "-shm"]
