import { expect, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, HashMap, Ref, Result } from "effect"
import { ViewOutOfDate } from "../../src/domain/game-store-refusals.ts"
import { GameId } from "../../src/domain/game.ts"
import { opened } from "../support/decisions.ts"
import {
  actAnswer, buildProgram, firstEntry, firstIntent, folded, gameId, initialName,
  initialText, memoryFiles, otherEntry, root, textOf,
} from "./fixtures.ts"
import { firstText, forkRefusal, forkText, heldImage, receipt, receivedName } from "./receive-fixtures.ts"

const writeBarrier = Effect.gen(function* () {
  const entered = yield* Deferred.make<undefined>()
  const release = yield* Deferred.make<undefined>()
  const waiting = yield* Deferred.make<undefined>()
  return {
    entered: Deferred.await(entered),
    release: Deferred.succeed(release, undefined),
    pause: Effect.andThen(Deferred.succeed(entered, undefined), Deferred.await(release)),
    wait: <A, E>(action: Effect.Effect<A, E>) => Effect.forkChild(
      Effect.ensuring(action, Deferred.succeed(waiting, undefined)), { startImmediately: true },
    ),
    finished: Deferred.isDone(waiting),
  }
})

it.effect("holds a longer receipt behind a short creation of the same game", () =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const barrier = yield* writeBarrier
    const { program } = yield* buildProgram({
      ...memory.store,
      create: (name, text) => Effect.andThen(barrier.pause, memory.store.create(name, text)),
    })
    const first = yield* Effect.forkChild(program.receiveGame(initialText))
    yield* barrier.entered
    const second = yield* barrier.wait(program.receiveGame(firstText))
    expect(yield* barrier.finished).toBe(false)
    expect(memory.saves).toEqual([])
    expect(memory.reads).toEqual([])
    yield* barrier.release
    expect(yield* Effect.result(Fiber.join(first))).toEqual(Result.succeed(receipt(1, root)))
    expect(yield* Effect.result(Fiber.join(second))).toEqual(Result.succeed(receipt(1, root, firstEntry)))
    expect(memory.saves).toEqual([
      { name: receivedName, before: undefined, after: initialText },
      { name: receivedName, before: initialText, after: firstText },
    ])
  }),
)

it.effect("holds a commit behind receipt and rejects the stale parent", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const barrier = yield* writeBarrier
    const { program } = yield* buildProgram({
      ...memory.store,
      replace: (name, before, after) => Effect.andThen(barrier.pause, memory.store.replace(name, before, after)),
    })
    yield* program.openGame(gameId)
    const first = yield* Effect.forkChild(program.receiveGame(firstText))
    yield* barrier.entered
    const second = yield* barrier.wait(program.commitAct(gameId, firstIntent, otherEntry))
    expect(yield* barrier.finished).toBe(false)
    expect(memory.saves).toEqual([])
    yield* barrier.release
    expect(yield* Effect.result(Fiber.join(first))).toEqual(Result.succeed(receipt(1, root, firstEntry)))
    expect(yield* Effect.result(Fiber.join(second))).toEqual(Result.fail(new ViewOutOfDate({ game: folded(root, firstEntry) })))
    expect(memory.saves).toEqual([{ name: initialName, before: initialText, after: firstText }])
  }),
)

it.effect("holds a receipt behind a commit and rejects the resulting fork", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const barrier = yield* writeBarrier
    const { program } = yield* buildProgram({
      ...memory.store,
      replace: (name, before, after) => Effect.andThen(barrier.pause, memory.store.replace(name, before, after)),
    })
    const first = yield* Effect.forkChild(program.commitAct(gameId, firstIntent, firstEntry))
    yield* barrier.entered
    const second = yield* barrier.wait(program.receiveGame(forkText))
    expect(yield* barrier.finished).toBe(false)
    expect(memory.saves).toEqual([])
    expect(memory.reads).toEqual([initialName])
    yield* barrier.release
    expect(yield* Effect.result(Fiber.join(first))).toEqual(Result.succeed(actAnswer(firstEntry, root)))
    expect(yield* Effect.result(Fiber.join(second))).toEqual(Result.fail(forkRefusal))
    expect(memory.saves).toEqual([{ name: initialName, before: initialText, after: firstText }])
  }),
)

it.effect.each([false, true])("releases the game permit for a killed waiter and closes a killed receipt, published %s", (published) =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const barrier = yield* writeBarrier
    let attempts = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      replace: (name, before, after) => Effect.gen(function* () {
        attempts += 1
        const write = memory.store.replace(name, before, after)
        if (attempts > 1) return yield* write
        if (published) yield* write
        yield* barrier.pause
      }),
    })
    yield* program.openGame(gameId)
    const first = yield* Effect.forkChild(program.receiveGame(firstText))
    yield* barrier.entered
    const second = yield* barrier.wait(program.receiveGame(firstText))
    expect(yield* barrier.finished).toBe(false)
    yield* Fiber.interrupt(second)
    expect(yield* Ref.get(held)).toEqual(heldImage(initialName, initialText, root))
    expect(attempts).toBe(1)
    yield* Fiber.interrupt(first)
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.texts).toEqual(new Map([[initialName, published ? firstText : initialText]]))
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(published ? 0 : 1, root, firstEntry)))
    expect(attempts).toBe(published ? 1 : 2)
    expect(memory.saves).toEqual([{ name: initialName, before: initialText, after: firstText }])
  }),
)

it.effect("releases both permits when a receipt is killed waiting for the store", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const barrier = yield* writeBarrier
    let scans = 0
    const { program } = yield* buildProgram({
      ...memory.store,
      list: Effect.gen(function* () {
        scans += 1
        if (scans === 1) yield* barrier.pause
        return yield* memory.store.list
      }),
    })
    const opening = yield* Effect.forkChild(program.openGame(gameId))
    yield* barrier.entered
    const other = GameId.make("other-game")
    const otherRoot = opened(other).entry
    const incoming = textOf(otherRoot)
    const receiving = yield* barrier.wait(program.receiveGame(incoming))
    expect(yield* barrier.finished).toBe(false)
    expect(scans).toBe(1)
    yield* Fiber.interrupt(receiving)
    expect(memory.saves).toEqual([])
    yield* barrier.release
    expect(yield* Fiber.join(opening)).toEqual(folded(root))
    expect(yield* Effect.result(program.receiveGame(incoming))).toEqual(Result.succeed(receipt(1, otherRoot)))
    expect(scans).toBe(2)
  }),
)

it.effect.each([false, true])("leaves no game open after a killed creation and answers the next receipt, published %s", (published) =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const barrier = yield* writeBarrier
    let attempts = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      create: (name, text) => Effect.gen(function* () {
        attempts += 1
        const write = memory.store.create(name, text)
        if (attempts > 1) return yield* write
        if (published) yield* write
        yield* barrier.pause
      }),
    })
    const first = yield* Effect.forkChild(program.receiveGame(firstText))
    yield* barrier.entered
    yield* Fiber.interrupt(first)
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.texts).toEqual(new Map(published ? [[receivedName, firstText]] : []))
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(published ? 0 : 2, root, firstEntry)))
    expect(attempts).toBe(published ? 1 : 2)
    expect(memory.saves).toEqual([{ name: receivedName, before: undefined, after: firstText }])
    expect(memory.texts).toEqual(new Map([[receivedName, firstText]]))
  }),
)

it.effect("holds a commit behind both stages of a handoff", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const barrier = yield* writeBarrier
    let reads = 0
    const { program } = yield* buildProgram({
      ...memory.store,
      read: (name) => Effect.gen(function* () {
        reads += 1
        if (reads === 2) yield* barrier.pause
        return yield* memory.store.read(name)
      }),
    })
    const handoff = yield* Effect.forkChild(program.handoffFile(gameId))
    yield* barrier.entered
    const commit = yield* barrier.wait(program.commitAct(gameId, firstIntent, firstEntry))
    expect(yield* barrier.finished).toBe(false)
    expect(memory.saves).toEqual([])
    yield* barrier.release
    expect(yield* Effect.result(Fiber.join(handoff))).toEqual(Result.succeed(initialText))
    expect(yield* Effect.result(Fiber.join(commit))).toEqual(Result.succeed(actAnswer(firstEntry, root)))
    expect(memory.texts).toEqual(new Map([[initialName, firstText]]))
  }),
)
