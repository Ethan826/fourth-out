import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Semaphore from "effect/Semaphore"
import * as String from "effect/String"
import { DatabaseSync } from "node:sqlite"
import { FolderInUse, FolderLock, FolderLockUnusable, GameFolderUnusable } from "../domain/folder-lock.ts"
import { checkLockEntry, openGameFolder } from "./node-folders.ts"
import { fileCall } from "./runtime-failure.ts"

/** Holds a local folder until layer shutdown. Refuses busy or unusable lock files without waiting. */
export const folderLockLayer = (folder: string) => Layer.effect(FolderLock, holdFolder(folder))

const holdFolder = Effect.fn("holdFolder")(function* (folder: string) {
  const location = yield* openGameFolder(folder).pipe(
    Effect.mapError(({ detail }) => new GameFolderUnusable({ folder, detail })),
  )
  // A refused second connection must never open a descriptor for the holder's inode.
  yield* Effect.acquireRelease(claim(folder, location.identity), () =>
    Ref.update(heldFolders, HashSet.remove(location.identity)),
  )
  const path = String.ReducerConcat.combineAll([location.path, "/", lockName])
  yield* checkLockEntry(path).pipe(Effect.mapError(({ detail }) => new FolderLockUnusable({ folder, detail })))
  const database = yield* Effect.acquireRelease(
    sqliteCall(folder, () => new DatabaseSync(path)),
    (database) => fileCall(() => { database.close() }).pipe(Effect.ignore({ log: true })),
  )
  yield* sqliteCall(folder, () => { database.exec("PRAGMA busy_timeout = 0") })
  const journal = yield* sqliteCall(folder, () => database.prepare("PRAGMA journal_mode").all())
  if (!rollbackJournal(journal)) {
    return yield* invalidDatabase(folder)
  }
  // A lock transaction writes no game data and needs no on-disk rollback journal.
  yield* sqliteCall(folder, () => {
    database.exec("PRAGMA journal_mode = MEMORY; BEGIN EXCLUSIVE")
  })
  yield* checkDatabase(folder, database)
  const writes = yield* Semaphore.make(1)
  return FolderLock.of({ folder: location.path, writes })
})

const claim = Effect.fn("claimFolderInProcess")(function* (folder: string, identity: string) {
  const available = yield* Ref.modify(heldFolders, (held) =>
    [!HashSet.has(held, identity), HashSet.add(held, identity)],
  )
  if (!available) {
    return yield* new FolderInUse({ folder })
  }
})

const checkDatabase = Effect.fn("checkLockDatabase")(function* (folder: string, database: DatabaseSync) {
  const entries = yield* sqliteCall(folder, () => database.prepare("SELECT name FROM sqlite_schema LIMIT 1").all())
  if (Arr.isReadonlyArrayNonEmpty(entries)) {
    return yield* invalidDatabase(folder)
  }
  const integrity = yield* sqliteCall(folder, () => database.prepare("PRAGMA quick_check").all())
  if (!integrityOk(integrity)) {
    return yield* invalidDatabase(folder)
  }
})

const sqliteCall = <A>(folder: string, operation: () => A) =>
  Effect.try({ try: operation, catch: (failure) => lockError(folder, failure) })

const lockError = (folder: string, failure: unknown) =>
  Predicate.hasProperty(failure, "errcode") && failure.errcode === sqliteBusy
    ? new FolderInUse({ folder })
    : new FolderLockUnusable({
      folder, detail: Predicate.isError(failure) ? failure.message : "SQLite could not hold the lock",
    })

const invalidDatabase = (folder: string) =>
  new FolderLockUnusable({ folder, detail: "The lock is not an empty SQLite database" })

const sqliteBusy = 5
const rollbackJournal = (rows: ReadonlyArray<unknown>) =>
  oneRow(rows, (row) => Predicate.hasProperty(row, "journal_mode") &&
    Predicate.isString(row.journal_mode) && row.journal_mode !== "wal")

const integrityOk = (rows: ReadonlyArray<unknown>) =>
  oneRow(rows, (row) => Predicate.hasProperty(row, "quick_check") && row.quick_check === "ok")

const oneRow = (rows: ReadonlyArray<unknown>, predicate: (row: unknown) => boolean) =>
  Arr.isReadonlyArrayEmpty(Arr.drop(rows, 1)) && Option.exists(Arr.head(rows), predicate)

const lockName = ".fourth-out.lock"
const heldFolders = Ref.makeUnsafe(HashSet.empty<string>())
