import { Effect, Option, String } from "effect"
import {
  lstatSync, mkdirSync, realpathSync, statSync, type EntryStats,
} from "node:fs"
import { FileCallFailed, fileCall, hasFileCode } from "./runtime-failure.ts"

/** Creates missing parents and resolves folder aliases to an absolute path. */
export const openGameFolder = Effect.fn("openGameFolder")(function* (
  folder: string,
) {
  yield* fileCall(() => mkdirSync(folder, { recursive: true }))
  const path = yield* fileCall(() => realpathSync(folder))
  const stats = yield* fileCall(() => statSync(path))
  if (!stats.isDirectory()) {
    return yield* new FileCallFailed({
      code: Option.none(), detail: "The path is not a folder",
    })
  }
  return path
})

/** Refuses aliases, nonplain lock entries and sidecars SQLite could modify. */
export const checkLockEntry = Effect.fn("checkLockEntry")(function* (
  path: string,
) {
  const entry = yield* status(path)
  const regular = Option.match(entry, {
    onNone: () => true,
    onSome: (stats) => stats.isFile() && stats.nlink === 1,
  })
  if (!regular) {
    return yield* new FileCallFailed({
      code: Option.none(),
      detail: "The lock must be a plain file with one name",
    })
  }
  yield* Effect.forEach(sidecars, (suffix) => refuseSidecar(path, suffix), {
    discard: true,
  })
})

const status = (path: string) =>
  fileCall(() => Option.some(lstatSync(path))).pipe(
    Effect.catchIf(
      (failure) => hasFileCode(failure, "ENOENT"),
      () => Effect.succeed(Option.none<EntryStats>()),
    ),
  )

const refuseSidecar = Effect.fnUntraced(function* (
  path: string, suffix: string,
) {
  const entry = yield* status(String.ReducerConcat.combineAll([path, suffix]))
  if (Option.isSome(entry)) {
    return yield* new FileCallFailed({
      code: Option.none(), detail: "A SQLite sidecar occupies a lock path",
    })
  }
})

const sidecars = ["-journal", "-wal", "-shm"]
