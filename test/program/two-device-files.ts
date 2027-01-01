import { assert } from "@effect/vitest"
import { Effect, Option, Predicate, Ref, Result } from "effect"
import {
  GameFileChanged, GameFileExists, GameFileFailed, GameFileNotPlain,
  GameFileOperation, GameFileUncertain, GameTextNotUnicode,
} from "../../src/domain/game-file-errors.ts"
import type { GameFileStore } from "../../src/domain/game-files.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { DeviceId } from "../../src/domain/ledger.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { ReceiveAction, SavedKind, type OpenGame } from "../../src/domain/saved-game.ts"
import type { proposeAct } from "../../src/features/propose-act.ts"
import { decideReceive } from "../../src/features/receive-game.ts"
import { gameFileName } from "../../src/features/save-game.ts"
import { buildProgram, gameId, memoryFiles, startSetup, textOf } from "./fixtures.ts"
import { memoizedFold } from "./save-oracle.ts"
import type { State, WriteTrouble } from "./save-search.ts"

export type Device = "A" | "B"
export type Fault = "fork" | "older" | "unchecked replace" | "unchecked repeat" | "shared identifiers"
export type Trouble = WriteTrouble | "name taken"
export type Operation = "create" | "replace"
interface Publication {
  readonly before: string | undefined
  readonly observed: string | undefined
  readonly after: string
  readonly operation: Operation
}

export const gameName = gameFileName(gameId, startSetup)
export const failed = new GameFileFailed({
  operation: GameFileOperation.enums.Prepare, detail: "failed before publication",
})
export const unicode = new GameTextNotUnicode({ name: gameName })

interface Attempt {
  readonly device: Device
  readonly receipt: boolean
  readonly fault: Fault | undefined
  readonly trouble: Trouble | undefined
}

export const twoDeviceFiles = Effect.fnUntraced(function* (
  state: State, attempt: Attempt, propose: typeof proposeAct, fold: ReturnType<typeof memoizedFold>,
) {
  const memory = memoryFiles(state.file === undefined ? [] : [[gameName, state.file]])
  const writes: Array<Publication> = []
  const attempts: Array<Operation> = []
  let nextIdentifier = state.nextIdentifier
  const ids = RandomIds.of({
    game: Effect.succeed(gameId),
    act: Effect.sync(() => DeviceId.make(
      `proposal-${attempt.fault === "shared identifiers" ? "shared" : attempt.device}-${String(nextIdentifier++)}`,
    )),
  })
  const store: GameFileStore = {
    ...memory.store,
    // A receipt first reads each listed file. Only its later comparison
    // receives the cached text from this faulty store.
    read: (name) => attempt.receipt && attempt.fault === "unchecked repeat" &&
      state.modelHeld !== undefined && (state.file === undefined || memory.reads.length > 0)
      ? Effect.succeed(state.modelHeld) : memory.store.read(name),
    create: (name, after) => Effect.suspend(() => {
      assert(name === gameName, "created under the wrong name")
      attempts.push("create")
      const observed = memory.texts.get(name)
      const publish = Effect.tap(memory.store.create(name, after), () => Effect.sync(() => {
        writes.push({ operation: "create", before: undefined, observed, after })
      }))
      return attempt.trouble === "name taken"
        ? Effect.fail(new GameFileExists({ name })) : disturb(publish, attempt.trouble)
    }),
    replace: (name, before, after) => Effect.suspend(() => {
      assert(name === gameName, "replaced under the wrong name")
      attempts.push("replace")
      const observed = memory.texts.get(name)
      const place = attempt.receipt && attempt.fault === "unchecked replace"
        ? Effect.sync(() => { memory.texts.set(name, after) })
        : memory.store.replace(name, before, after)
      const publish = Effect.tap(place, () => Effect.sync(() => {
        writes.push({ operation: "replace", before, observed, after })
      }))
      return replaceWithTrouble(publish, attempt.trouble)
    }),
  }
  const planReceive: typeof decideReceive = (local, entries) => {
    const answer = decideReceive(local, entries)
    if (Option.isNone(local)) return answer
    if (attempt.fault === "fork" && Result.isFailure(answer) &&
      Predicate.isTagged(answer.failure, "LedgersDoNotJoin")) {
      return overwrite(local.value, entries, fold)
    }
    if (attempt.fault === "older" && entries.length < local.value.game.entries.length &&
      Result.isSuccess(answer)) return overwrite(local.value, entries, fold)
    return answer
  }
  const injectPlan = attempt.fault === "fork" || attempt.fault === "older"
  const { program, held } = yield* buildProgram(
    store, ids, state.held, propose, undefined, injectPlan ? planReceive : undefined,
  )
  return {
    program, writes, attempts,
    stateAfter: Effect.map(Ref.get(held), (snapshot) => ({
      file: memory.texts.get(gameName), held: snapshot, nextIdentifier,
    })),
  }
})

const overwrite = (
  opened: OpenGame,
  entries: ReadonlyArray<GameEntry>,
  fold: ReturnType<typeof memoizedFold>,
) => {
  // The incoming text is canonical throughout this search.
  const game = fold(textFor(entries))
  return Result.succeed({
    answer: { _tag: SavedKind.enums.GameReceived, game, added: game.entries.length - opened.game.entries.length },
    write: { _tag: ReceiveAction.enums.Replace, opened },
  })
}

const textFor = (entries: Parameters<typeof decideReceive>[1]) => {
  const [setup, ...acts] = entries
  assert(setup !== undefined, "a handoff needs a setup")
  return textOf(setup, ...acts)
}

const unclear = Effect.fail(new GameFileUncertain({ name: gameName, detail: "publication unclear" }))

const disturb = <Error>(publish: Effect.Effect<void, Error>, trouble: Trouble | undefined) => {
  switch (trouble) {
    case "failed": return Effect.fail(failed)
    case "not unicode": return Effect.fail(unicode)
    case "unclear before": return unclear
    case "unclear after": return Effect.andThen(publish, unclear)
    case "kill before": return Effect.interrupt
    case "kill after": return Effect.andThen(publish, Effect.interrupt)
    default: return publish
  }
}

const replaceWithTrouble = <Error>(publish: Effect.Effect<void, Error>, trouble: Trouble | undefined) => {
  switch (trouble) {
    case "changed": return Effect.fail(new GameFileChanged({ name: gameName }))
    case "not plain": return Effect.fail(new GameFileNotPlain({ name: gameName }))
    default: return disturb(publish, trouble)
  }
}
