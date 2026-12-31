import { expect, it } from "@effect/vitest"
import { Cause, Deferred, Effect, Exit, Fiber, Result } from "effect"
import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs"
import { GameFileChanged, GameFileOperation, GameTextNotUnicode } from "../../src/domain/game-file-errors.ts"
import { GameFiles } from "../../src/domain/game-files.ts"
import { diskGameFiles } from "../../src/runtime/disk-game-files.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"
import { nodeFileCalls } from "../../src/runtime/node-files.ts"
import { fixedBytes, gameName, inStore, temporaryName, withFolder } from "./fixtures.ts"

it.effect("startup removes only plain files whose temporary name matches exactly", () =>
  withFolder((folder) => Effect.gen(function* () {
    const linked = ".fourth-out-11111111111111111111111111111111.tmp"
    const directory = ".fourth-out-22222222222222222222222222222222.tmp"
    const near = [
      ".fourth-out-3333333333333333333333333333333.tmp",
      ".fourth-out-333333333333333333333333333333333.tmp",
      ".fourth-out-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.tmp",
      ".fourth-out-44444444444444444444444444444444.tmp\n",
    ]
    writeFileSync(`${folder}/${temporaryName}`, "remove")
    mkdirSync(`${folder}/${directory}`, { recursive: true })
    symlinkSync(near[0] ?? "unexpected.txt", `${folder}/${linked}`)
    for (const name of near) writeFileSync(`${folder}/${name}`, name)
    yield* inStore(folder, GameFiles)
    expect([...readdirSync(folder)].sort()).toEqual([".fourth-out.lock", linked, directory, ...near].sort())
    expect(readlinkSync(`${folder}/${linked}`)).toBe(near[0])
    expect(lstatSync(`${folder}/${directory}`).isDirectory()).toBe(true)
    for (const name of near) expect(readFileSync(`${folder}/${name}`, "utf8")).toBe(name)
  })),
)

it.effect("a temporary collision fails once and keeps the preexisting bytes", () =>
  withFolder((folder) => Effect.gen(function* () {
    const files = yield* diskGameFiles(nodeFileCalls(folder), fixedBytes)
    writeFileSync(`${folder}/${temporaryName}`, "preexisting")
    expect(yield* Effect.result(files.create(gameName, "new"))).toMatchObject({
      failure: { _tag: "GameFileFailed", operation: GameFileOperation.enums.Prepare },
    })
    expect(readFileSync(`${folder}/${temporaryName}`, "utf8")).toBe("preexisting")
    expect([...readdirSync(folder)].sort()).toEqual([temporaryName, ".fourth-out.lock"].sort())
  }).pipe(Effect.provide(folderLockLayer(folder)))),
)

it.effect("invalid text or before performs no file call and asks for no random bytes", () =>
  withFolder((folder) => Effect.gen(function* () {
    const real = nodeFileCalls(folder)
    const files = yield* diskGameFiles({
      ...real,
      reserve: () => Effect.die("invalid input tried to reserve a name"),
      read: () => Effect.die("invalid input tried to read the game"),
    }, () => Effect.die("invalid input requested random bytes"))
    const failure = Result.fail(new GameTextNotUnicode({ name: gameName }))
    expect(yield* Effect.result(files.create(gameName, "\ud800"))).toEqual(failure)
    expect(yield* Effect.result(files.replace(gameName, "\udfff", "valid"))).toEqual(failure)
    expect(yield* Effect.result(files.replace(gameName, "valid", "\ud800"))).toEqual(failure)
    expect(readdirSync(folder)).toEqual([".fourth-out.lock"])
  }).pipe(Effect.provide(folderLockLayer(folder)))),
)

it.effect("a waiting replacement runs after the first and sees changed bytes", () =>
  withFolder((folder) => twoSaves(folder, false)),
)

it.effect("an interrupted active save finishes and an interrupted waiter never makes a file call", () =>
  withFolder((folder) => twoSaves(folder, true)),
)

const twoSaves = (folder: string, interrupt: boolean) => Effect.gen(function* () {
  writeFileSync(`${folder}/${gameName}`, "original")
  const real = nodeFileCalls(folder)
  const entered = yield* Deferred.make<undefined>()
  const release = yield* Deferred.make<undefined>()
  let reservations = 0
  const files = yield* diskGameFiles({
    ...real,
    reserve: (name) => Effect.suspend(() => {
      reservations++
      return real.reserve(name)
    }),
    write: (handle, bytes) => Effect.gen(function* () {
      yield* Deferred.succeed(entered, undefined)
      yield* Deferred.await(release)
      yield* real.write(handle, bytes)
    }),
  }, fixedBytes)

  yield* Effect.gen(function* () {
    const first = yield* Effect.forkChild(files.replace(gameName, "original", "winner"), { startImmediately: true })
    yield* Deferred.await(entered)
    const second = yield* Effect.forkChild(files.replace(gameName, "original", "loser"), { startImmediately: true })
    expect(reservations).toBe(1)
    if (interrupt) {
      yield* Effect.forkChild(Fiber.interrupt(first), { startImmediately: true })
      yield* Effect.forkChild(Fiber.interrupt(second), { startImmediately: true })
      expect(reservations).toBe(1)
    }
    yield* Deferred.succeed(release, undefined)
    const firstExit = yield* Fiber.await(first)
    const secondExit = yield* Fiber.await(second)
    if (interrupt) {
      expect(Exit.hasInterrupts(firstExit)).toBe(true)
      expect(Exit.hasInterrupts(secondExit)).toBe(true)
      expect(reservations).toBe(1)
    } else {
      expect(firstExit).toEqual(Exit.succeed(undefined))
      expect(Exit.isFailure(secondExit) && Cause.findErrorOption(secondExit.cause)).toMatchObject({
        value: new GameFileChanged({ name: gameName }),
      })
      expect(reservations).toBe(2)
    }
    expect(readFileSync(`${folder}/${gameName}`, "utf8")).toBe("winner")
  }).pipe(Effect.ensuring(Deferred.succeed(release, undefined)))
}).pipe(Effect.provide(folderLockLayer(folder)))
