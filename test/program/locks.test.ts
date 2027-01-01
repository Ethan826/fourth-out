import { expect, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, HashMap, Option, Ref, Result } from "effect"
import { ViewOutOfDate } from "../../src/domain/game-store-refusals.ts"
import { GameId } from "../../src/domain/game.ts"
import { EntryKind, type DeviceId } from "../../src/domain/ledger.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { fileName } from "../runtime/fixtures.ts"
import { opened } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import {
  actAnswer, buildProgram, firstEntry, firstIntent, folded, gameId, initialName,
  initialText, memoryFiles, otherEntry, root, startSetup, textOf,
} from "./fixtures.ts"

const otherId = GameId.make("other-game")
const otherName = fileName("other.jsonl")
const otherRoot = opened(otherId).entry
const parallelEntry = { ...otherEntry, id: ref("2@parallel") }
const savedFirst = actAnswer(firstEntry, root)

it.effect("lets another game publish while a same-game commit waits and becomes stale", () =>
  Effect.gen(function* () {
    const memory = memoryFiles([[initialName, initialText], [otherName, textOf(otherRoot)]])
    const entered = yield* Deferred.make<undefined>()
    const release = yield* Deferred.make<undefined>()
    const { program } = yield* buildProgram({
      ...memory.store,
      replace: (name, before, after) => Effect.gen(function* () {
        if (name === initialName) {
          yield* Deferred.succeed(entered, undefined)
          yield* Deferred.await(release)
        }
        yield* memory.store.replace(name, before, after)
      }),
    })
    const first = yield* Effect.forkChild(program.commitAct(gameId, firstIntent, firstEntry))
    yield* Deferred.await(entered)
    const second = yield* Effect.forkChild(
      program.commitAct(gameId, firstIntent, otherEntry), { startImmediately: true },
    )
    expect(yield* program.commitAct(otherId, firstIntent, parallelEntry))
      .toEqual(actAnswer(parallelEntry, otherRoot))
    expect(memory.texts.get(initialName)).toBe(initialText)
    expect(memory.saves.map(({ name }) => name)).toEqual([otherName])
    yield* Deferred.succeed(release, undefined)
    expect(yield* Fiber.join(first)).toEqual(savedFirst)
    expect(yield* Effect.result(Fiber.join(second))).toEqual(Result.fail(new ViewOutOfDate({ game: folded(root, firstEntry) })))
    expect(memory.saves.map(({ name }) => name)).toEqual([otherName, initialName])
  }),
)

it.effect("serializes equal concurrent starts through one publication", () =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const entered = yield* Deferred.make<undefined>()
    const release = yield* Deferred.make<undefined>()
    const { program } = yield* buildProgram({
      ...memory.store,
      create: (name, text) => Effect.gen(function* () {
        yield* Deferred.succeed(entered, undefined)
        yield* Deferred.await(release)
        yield* memory.store.create(name, text)
      }),
    })
    const starting = yield* Effect.forkChild(program.startGame(gameId, startSetup))
    yield* Deferred.await(entered)
    const repeating = yield* Effect.forkChild(
      program.startGame(gameId, startSetup), { startImmediately: true },
    )
    expect(memory.saves).toEqual([])
    yield* Deferred.succeed(release, undefined)
    const expected = {
      ...root, id: ref("1@first"), parents: [],
      act: { _tag: EntryKind.enums.Setup, game: gameId, setup: startSetup },
    }
    const answer = { _tag: SavedKind.enums.GameStarted, game: folded(expected) }
    expect(yield* Fiber.join(starting)).toEqual(answer)
    expect(yield* Fiber.join(repeating)).toEqual(answer)
    expect(memory.saves).toEqual([{
      name: fileName("det-bal-fixtureg.jsonl"), before: undefined, after: textOf(expected),
    }])
  }),
)

it.effect.each([false, true])("releases the waiter's permit and closes a killed write after publication %s", (published) =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const entered = yield* Deferred.make<undefined>()
    let attempts = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      replace: (name, before, after) => Effect.gen(function* () {
        attempts += 1
        if (attempts !== 1) return yield* memory.store.replace(name, before, after)
        if (published) yield* memory.store.replace(name, before, after)
        yield* Deferred.succeed(entered, undefined)
        return yield* Effect.never
      }),
    })
    const writing = yield* Effect.forkChild(program.commitAct(gameId, firstIntent, firstEntry))
    yield* Deferred.await(entered)
    const waiting = yield* Effect.forkChild(
      program.commitAct(gameId, firstIntent, otherEntry), { startImmediately: true },
    )
    yield* Fiber.interrupt(waiting)
    expect(Option.isSome(HashMap.get(yield* Ref.get(held), gameId))).toBe(true)
    expect(attempts).toBe(1)
    yield* Fiber.interrupt(writing)
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.texts.get(initialName)).toBe(published ? textOf(root, firstEntry) : initialText)
    expect(yield* program.commitAct(gameId, firstIntent, firstEntry)).toEqual(savedFirst)
    expect(attempts).toBe(published ? 1 : 2)
    expect(memory.saves).toHaveLength(1)
    expect(memory.texts.get(initialName)).toBe(textOf(root, firstEntry))
  }),
)

it.effect("keeps the store permit when a different game is interrupted while waiting", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const entered = yield* Deferred.make<undefined>()
    const release = yield* Deferred.make<undefined>()
    let scans = 0
    const { program } = yield* buildProgram({
      ...memory.store,
      list: Effect.gen(function* () {
        scans += 1
        yield* Deferred.succeed(entered, undefined)
        yield* Deferred.await(release)
        return yield* memory.store.list
      }),
    })
    const opening = yield* Effect.forkChild(program.openGame(gameId))
    yield* Deferred.await(entered)
    const waiting = yield* Effect.forkChild(
      program.startGame(otherId, startSetup), { startImmediately: true },
    )
    yield* Fiber.interrupt(waiting)
    expect(scans).toBe(1)
    yield* Deferred.succeed(release, undefined)
    expect(yield* Fiber.join(opening)).toEqual(folded(root))
    const assigned: DeviceId = ref("1@first").device
    const startedRoot = { ...otherRoot, id: { ...otherRoot.id, device: assigned } }
    expect(yield* program.startGame(otherId, startSetup)).toEqual({
      _tag: SavedKind.enums.GameStarted, game: folded(startedRoot),
    })
    expect(scans).toBe(2)
  }),
)
