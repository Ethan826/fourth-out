import { expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Predicate, Result } from "effect"
import { linkSync, lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { FolderInUse, FolderLock } from "../../src/domain/folder-lock.ts"
import { GameFiles } from "../../src/domain/game-files.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"
import { child } from "./child.ts"
import { inStore, temporaryName, withFolder } from "./fixtures.ts"

const lockEntry = ".fourth-out.lock"

it.live("one of twelve simultaneous processes holds the folder and a killed holder frees it", () =>
  withFolder((folder) => Effect.scoped(Effect.gen(function* () {
    const launcher = yield* child(["race", folder])
    const ready = yield* Effect.forEach(Arr.range(0, 11), launcher.line)
    expect(ready).toEqual(Array.from({ length: 12 }, () => "ready"))
    const answers = yield* Effect.forEach(Arr.range(12, 23), launcher.line)
    expect(answers.filter((answer) => answer === "held")).toHaveLength(1)
    expect(answers.filter((answer) => answer === "busy")).toHaveLength(11)
    expect(yield* launcher.line(24)).toBe("SIGKILL")
    expect(yield* launcher.line(25)).toBe("held")
    expect(yield* launcher.finished).toEqual({ code: 0, signal: null })
  }))),
)

it.live("a refused second scope cannot unlock the first scope for a third process", () =>
  withFolder((folder) => Effect.scoped(Effect.gen(function* () {
    yield* Effect.gen(function* () {
      yield* FolderLock
      const second = yield* Effect.result(FolderLock.pipe(Effect.provide(folderLockLayer(`${folder}/.`))))
      expect(second).toEqual(Result.fail(new FolderInUse({ folder: `${folder}/.` })))
      const third = yield* child(["lock", folder])
      expect(yield* third.line(0)).toBe("busy")
    }).pipe(Effect.provide(folderLockLayer(folder)))
    const reopened = yield* Effect.result(FolderLock.pipe(Effect.provide(folderLockLayer(folder))))
    expect(Result.isSuccess(reopened), "the same process can reacquire the released lock").toBe(true)
    const next = yield* child(["lock", folder])
    expect(yield* next.line(0)).toBe("held")
  }))),
)

it.live("a refused disk startup removes no temporarily named files", () =>
  withFolder((folder) => Effect.scoped(Effect.gen(function* () {
    writeFileSync(`${folder}/${temporaryName}`, "leftover")
    const holder = yield* child(["lock", folder])
    expect(yield* holder.line(0)).toBe("held")
    const refused = yield* Effect.result(inStore(folder, GameFiles))
    expect(refused).toEqual(Result.fail(new FolderInUse({ folder })))
    expect(readFileSync(`${folder}/${temporaryName}`, "utf8")).toBe("leftover")
  }))),
)

it.effect("refuses text, a directory, or a symlink at the lock name and leaves each intact", () =>
  withFolder((folder) => Effect.gen(function* () {
    const paths = ["text", "directory", "link"]
    for (const path of paths) mkdirSync(`${folder}/${path}`, { recursive: true })
    const text = `${folder}/text/${lockEntry}`
    const directory = `${folder}/directory/${lockEntry}`
    const link = `${folder}/link/${lockEntry}`
    writeFileSync(text, "existing text")
    mkdirSync(directory, { recursive: true })
    writeFileSync(`${directory}/keep`, "existing directory")
    symlinkSync("../text/.fourth-out.lock", link)
    for (const path of paths) {
      const result = yield* Effect.result(FolderLock.pipe(Effect.provide(folderLockLayer(`${folder}/${path}`))))
      expect(result).toMatchObject({ failure: { _tag: "FolderLockUnusable" } })
    }
    expect(readFileSync(text, "utf8")).toBe("existing text")
    expect(readFileSync(`${directory}/keep`, "utf8")).toBe("existing directory")
    expect(readlinkSync(link)).toBe("../text/.fourth-out.lock")
  })),
)

it.effect("creates a folder with missing parents and refuses a file as the folder", () =>
  withFolder((folder) => Effect.gen(function* () {
    const nested = `${folder}/missing/deep`
    yield* inStore(nested, GameFiles)
    expect(lstatSync(nested).isDirectory()).toBe(true)
    const file = `${folder}/ordinary-file`
    writeFileSync(file, "stay")
    expect(yield* Effect.result(inStore(file, GameFiles))).toMatchObject({
      failure: { _tag: "GameFolderUnusable", folder: file },
    })
    expect(readFileSync(file, "utf8")).toBe("stay")
  })),
)

it.effect("leaves a foreign SQLite sidecar intact instead of letting SQLite recover it", () =>
  withFolder((folder) => Effect.gen(function* () {
    const sidecar = `${folder}/${lockEntry}-journal`
    writeFileSync(sidecar, "belongs to someone else")
    expect(yield* Effect.result(inStore(folder, GameFiles))).toMatchObject({
      failure: { _tag: "FolderLockUnusable", folder },
    })
    expect(readFileSync(sidecar, "utf8")).toBe("belongs to someone else")
  })),
)

it.effect("refuses a WAL database containing someone else's tables and leaves its bytes intact", () =>
  withFolder((folder) => Effect.gen(function* () {
    const path = `${folder}/${lockEntry}`
    yield* Effect.acquireUseRelease(
      Effect.sync(() => new DatabaseSync(path)),
      (database) => Effect.sync(() => { database.exec("PRAGMA journal_mode=WAL; CREATE TABLE existing(value TEXT)") }),
      (database) => Effect.sync(() => { database.close() }),
    )
    const prior = readFileSync(path)
    expect(yield* Effect.result(inStore(folder, GameFiles))).toMatchObject({
      failure: { _tag: "FolderLockUnusable", folder },
    })
    expect(readFileSync(path)).toEqual(prior)
  })),
)

it.effect("refuses a rollback-journal database containing a table and leaves its bytes intact", () =>
  withFolder((folder) => Effect.gen(function* () {
    const path = `${folder}/${lockEntry}`
    yield* Effect.acquireUseRelease(
      Effect.sync(() => new DatabaseSync(path)),
      (database) => Effect.sync(() => { database.exec("CREATE TABLE existing(value TEXT)") }),
      (database) => Effect.sync(() => { database.close() }),
    )
    const prior = readFileSync(path)
    const result = yield* Effect.result(inStore(folder, GameFiles))
    expect(result, "a rollback-journal database with a table is unusable").toMatchObject({
      failure: { _tag: "FolderLockUnusable", folder },
    })
    expect(readFileSync(path)).toEqual(prior)
  })),
)

it.effect("refuses an empty schema with an unreferenced SQLite page and leaves its bytes intact", () =>
  withFolder((folder) => Effect.gen(function* () {
    const path = `${folder}/${lockEntry}`
    yield* Effect.acquireUseRelease(
      Effect.sync(() => new DatabaseSync(path)),
      (database) => Effect.sync(() => { database.exec("VACUUM") }),
      (database) => Effect.sync(() => { database.close() }),
    )
    const empty = readFileSync(path)
    const prior = new Uint8Array(empty.length * 2)
    prior.set(empty)
    // The single-page database now claims a second page that nothing owns.
    new DataView(prior.buffer).setUint32(28, 2)
    writeFileSync(path, prior)
    yield* Effect.acquireUseRelease(
      Effect.sync(() => new DatabaseSync(path)),
      (database) => Effect.sync(() => {
        expect(database.prepare("SELECT name FROM sqlite_schema").all()).toEqual([])
        const reports = database.prepare("PRAGMA quick_check").all()
        expect(reports).toHaveLength(1)
        const [report] = reports
        expect(Predicate.hasProperty(report, "quick_check") && report.quick_check)
          .toMatch(/Page 2.*never used/)
      }),
      (database) => Effect.sync(() => { database.close() }),
    )
    expect(yield* Effect.result(inStore(folder, GameFiles))).toMatchObject({
      failure: { _tag: "FolderLockUnusable", folder },
    })
    expect(Uint8Array.from(readFileSync(path))).toEqual(prior)
  })),
)

it.effect("refuses a lock inode already reachable through a game filename", () =>
  withFolder((folder) => Effect.gen(function* () {
    const path = `${folder}/${lockEntry}`
    const alias = `${folder}/alias.jsonl`
    writeFileSync(path, new Uint8Array())
    linkSync(path, alias)
    expect(yield* Effect.result(inStore(folder, GameFiles))).toMatchObject({
      failure: { _tag: "FolderLockUnusable", folder },
    })
    expect(lstatSync(path).nlink).toBe(2)
    expect(lstatSync(alias).nlink).toBe(2)
  })),
)
