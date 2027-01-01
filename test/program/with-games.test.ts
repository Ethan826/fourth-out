import { expect, it } from "@effect/vitest"
import { Deferred, Effect, Exit, Fiber, Result } from "effect"
import { FolderInUse } from "../../src/domain/folder-lock.ts"
import { withGames } from "../../src/program/with-games.ts"
import { withFolder } from "../runtime/fixtures.ts"

it.effect("releases the folder after success, refusal and interruption", () =>
  withFolder((folder) => Effect.gen(function* () {
    const list = withGames(folder, (program) => program.listGames)
    expect(yield* list).toEqual([])
    expect(yield* Effect.result(withGames(folder, () => Effect.fail("use failed"))))
      .toEqual(Result.fail("use failed"))
    expect(yield* list).toEqual([])

    const entered = yield* Deferred.make<undefined>()
    const owner = yield* Effect.forkChild(withGames(folder, () =>
      Effect.andThen(Deferred.succeed(entered, undefined), Effect.never)))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(owner)
    expect(Exit.hasInterrupts(yield* Fiber.await(owner))).toBe(true)
    expect(yield* list).toEqual([])
  })),
)

it.effect("a failed contender cannot start use or release the owner's lock", () =>
  withFolder((folder) => Effect.gen(function* () {
    const entered = yield* Deferred.make<undefined>()
    const end = yield* Deferred.make<undefined>()
    const first = yield* Effect.forkChild(withGames(folder, () =>
      Effect.andThen(Deferred.succeed(entered, undefined), Deferred.await(end))))
    yield* Deferred.await(entered)
    let uses = 0
    const contender = withGames(folder, () => {
      uses += 1
      return Effect.void
    })
    expect(yield* Effect.result(contender)).toEqual(Result.fail(new FolderInUse({ folder })))
    expect(yield* Effect.result(contender)).toEqual(Result.fail(new FolderInUse({ folder })))
    expect(uses).toBe(0)
    yield* Deferred.succeed(end, undefined)
    yield* Fiber.join(first)
    expect(yield* Effect.result(contender)).toEqual(Result.succeed(undefined))
    expect(uses).toBe(1)
  })),
)
