import { expect, it } from "@effect/vitest"
import { Effect, HashMap, Ref, Result } from "effect"
import {
  GameFileFailed, GameFileNotPlain, GameFileOperation,
} from "../../src/domain/game-file-errors.ts"
import {
  GameDoesNotFold, GameInSeveralFiles, GameNotFound,
} from "../../src/domain/game-store-refusals.ts"
import { GameId } from "../../src/domain/game.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind, ReferenceRole } from "../../src/domain/ledger.ts"
import { MissingReference, SetupMissing } from "../../src/features/fold.ts"
import { NotHandoffFile } from "../../src/format/handoff/errors.ts"
import { fileName } from "../runtime/fixtures.ts"
import { originalText } from "../runtime/save-model.ts"
import { opened } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import {
  badSetup, buildProgram, firstEntry, folded, gameId, initialText,
  memoryFiles, root, startSetup, textOf,
} from "./fixtures.ts"

const absentId = GameId.make("absent")

const anotherId = GameId.make("another")
const anotherRoot = opened(anotherId).entry
const refusedId = GameId.make("bad-lineup")
const refusedRoot: GameEntry = {
  id: ref("1@bad-lineup"), parents: [],
  act: { _tag: EntryKind.enums.Setup, game: refusedId, setup: badSetup },
}
const brokenId = GameId.make("broken-graph")
const brokenRoot = opened(brokenId).entry
const brokenAct = { ...firstEntry, parents: [ref("1@missing")] }
const missingParent = new MissingReference({
  entry: brokenAct.id, role: ReferenceRole.enums.Parent, missing: ref("1@missing"),
})
const soloOrphan = {
  ...firstEntry, parents: [ref("1@missing")],
  act: { ...firstEntry.act, anchor: ref("1@missing") },
}

const unreadable = fileName("a-unreadable.jsonl")
const invalid = fileName("b-invalid.jsonl")
const setupMissing = fileName("c-no-setup.jsonl")
const duplicateOne = fileName("d-duplicate-one.jsonl")
const good = fileName("e-good.jsonl")
const duplicateTwo = fileName("f-duplicate-two.jsonl")
const refusedSetup = fileName("g-refused-setup.jsonl")
const duplicateThree = fileName("h-duplicate-three.jsonl")
const broken = fileName("i-broken.jsonl")
const duplicates = new GameInSeveralFiles({
  names: [duplicateOne, duplicateTwo, duplicateThree],
})
const readError = new GameFileNotPlain({ name: unreadable })
const decodeError = new NotHandoffFile()
const brokenFold = new GameDoesNotFold({ refusals: [missingParent] })

const catalogFixture = () => {
  const memory = memoryFiles([
    [unreadable, initialText],
    [invalid, String.fromCharCode(...originalText)],
    [setupMissing, textOf(soloOrphan)],
    [duplicateOne, initialText],
    [good, textOf(anotherRoot)],
    [duplicateTwo, textOf(root, brokenAct)],
    [refusedSetup, textOf(refusedRoot)],
    [duplicateThree, textOf(root, firstEntry)],
    [broken, textOf(brokenRoot, brokenAct)],
  ])
  return {
    ...memory,
    store: {
      ...memory.store,
      read: (name: typeof unreadable) => name === unreadable
        ? Effect.fail(readError) : memory.store.read(name),
    },
  }
}

it.effect("lists every file in store order with all diagnostics and duplicate claims", () =>
  Effect.gen(function* () {
    const memory = catalogFixture()
    const before = new Map(memory.texts)
    const { program, held } = yield* buildProgram(memory.store)
    expect(yield* program.listGames).toEqual([
      { name: unreadable, result: Result.fail(readError) },
      { name: invalid, result: Result.fail(decodeError) },
      { name: setupMissing, result: Result.fail(new GameDoesNotFold({ refusals: [
        missingParent,
        new MissingReference({ entry: firstEntry.id, role: ReferenceRole.enums.Anchor, missing: ref("1@missing") }),
        new SetupMissing(),
      ] })) },
      { name: duplicateOne, result: Result.fail(new GameInSeveralFiles({
        names: [duplicateTwo, duplicateThree],
      })) },
      { name: good, result: Result.succeed(folded(anotherRoot)) },
      { name: duplicateTwo, result: Result.fail(new GameInSeveralFiles({
        names: [duplicateOne, duplicateThree],
      })) },
      { name: refusedSetup, result: Result.succeed(folded(refusedRoot)) },
      { name: duplicateThree, result: Result.fail(new GameInSeveralFiles({
        names: [duplicateOne, duplicateTwo],
      })) },
      { name: broken, result: Result.fail(brokenFold) },
    ])
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.texts).toEqual(before)
    expect(memory.saves).toEqual([])
  }),
)

it.effect("opens by setup ID and preserves all opening and listing refusals", () =>
  Effect.gen(function* () {
    const { store, saves } = catalogFixture()
    const { program } = yield* buildProgram(store)
    expect(yield* Effect.result(program.openGame(gameId))).toEqual(Result.fail(duplicates))
    expect(yield* Effect.result(program.openGame(brokenId))).toEqual(Result.fail(brokenFold))
    expect(yield* Effect.result(program.openGame(absentId))).toEqual(Result.fail(new GameNotFound<GameFileNotPlain | NotHandoffFile>({
      files: [{ name: unreadable, refusal: readError }, { name: invalid, refusal: decodeError }],
    })))
    expect(yield* program.openGame(refusedId)).toEqual(folded(refusedRoot))
    expect(yield* program.openGame(anotherId)).toEqual(folded(anotherRoot))
    expect(yield* Effect.result(program.startGame(gameId, startSetup))).toEqual(Result.fail(duplicates))
    expect(yield* Effect.result(program.startGame(brokenId, startSetup))).toEqual(Result.fail(brokenFold))
    expect(saves).toEqual([])
    const failed = new GameFileFailed({ operation: GameFileOperation.enums.List, detail: "listing refused" })
    const blocked = yield* buildProgram({ ...store, list: Effect.fail(failed) })
    expect(yield* Effect.result(blocked.program.listGames)).toEqual(Result.fail(failed))
    expect(yield* Effect.result(blocked.program.openGame(gameId))).toEqual(Result.fail(failed))
  }),
)

it.effect("returns a held game and detects a second file on a repeated start", () =>
  Effect.gen(function* () {
    const { store, texts, reads, saves } = memoryFiles([[duplicateOne, initialText]])
    const { program } = yield* buildProgram(store)
    expect(yield* program.openGame(gameId)).toEqual(folded(root))
    texts.set(duplicateTwo, initialText)
    expect(yield* program.openGame(gameId)).toEqual(folded(root))
    expect(reads).toEqual([duplicateOne])
    expect(yield* Effect.result(program.startGame(gameId, startSetup))).toEqual(
      Result.fail(new GameInSeveralFiles({ names: [duplicateOne, duplicateTwo] })),
    )
    expect(saves).toEqual([])
  }),
)
