import { expect, it } from "@effect/vitest"
import { Effect, HashMap, Ref, Result } from "effect"
import {
  GameFileFailed, GameFileMissing, GameFileNotPlain, GameFileOperation,
  GameFileUncertain,
} from "../../src/domain/game-file-errors.ts"
import {
  GameNameTaken, GameNotFound, NotSaved,
  SaveUnclear,
} from "../../src/domain/game-store-refusals.ts"
import { GameId, IllegalLineupReason, Team } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { IllegalLineup } from "../../src/features/step.ts"
import { fileName } from "../runtime/fixtures.ts"
import { fixedRandomIds } from "../runtime/fixed-ids.ts"
import { ref } from "../support/ledger.ts"
import {
  actAnswer, badSetup, buildProgram, expectActProposal, firstEntry, firstIntent,
  fixtureIds, folded, gameId, initialName, initialText, memoryFiles, otherEntry,
  root, startSetup, teamIds, textOf,
} from "./fixtures.ts"

const newId = GameId.make("3F9A0C2E-even-longer")
const newName = fileName("det-bal-3f9a0c2e.jsonl")
const newRoot: GameEntry = {
  id: ref("1@first"), parents: [],
  act: { _tag: EntryKind.enums.Setup, game: newId, setup: startSetup },
}
const started = { _tag: SavedKind.enums.GameStarted, game: folded(newRoot) }
const prepareFailed = new GameFileFailed({
  operation: GameFileOperation.enums.Prepare, detail: "could not prepare",
})
const uncertain = new GameFileUncertain({ name: newName, detail: "after link" })

it.effect("replays identical starts before and after restart with the original saved setup", () =>
  Effect.gen(function* () {
    const { store, texts, saves } = memoryFiles([])
    const { program } = yield* buildProgram(store)
    expect(yield* program.startGame(newId, startSetup)).toEqual(started)
    expect(yield* program.startGame(newId, badSetup)).toEqual(started)
    const restarted = yield* buildProgram(store)
    expect(yield* restarted.program.startGame(newId, teamIds("SEA", "OAK"))).toEqual(started)
    expect(saves).toEqual([{ name: newName, before: undefined, after: textOf(newRoot) }])
    expect(texts).toEqual(new Map([[newName, textOf(newRoot)]]))
  }),
)

it.effect.each([false, true])("retries an uncertain creation with publication %s", (published) =>
  Effect.gen(function* () {
    const { store, texts, saves } = memoryFiles([])
    const ids = yield* RandomIds
    let attempts = 0
    const { program, held } = yield* buildProgram({
      ...store,
      create: (name, text) => Effect.gen(function* () {
        attempts += 1
        if (attempts > 1) return yield* store.create(name, text)
        if (published) yield* store.create(name, text)
        return yield* Effect.fail(uncertain)
      }),
    }, ids)
    expect(yield* Effect.result(program.startGame(newId, startSetup))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(texts.get(newName)).toBe(published ? textOf(newRoot) : undefined)
    const saved = published ? newRoot : { ...newRoot, id: ref("1@second") }
    expect(yield* program.startGame(newId, startSetup)).toEqual({
      _tag: SavedKind.enums.GameStarted, game: folded(saved),
    })
    expect(texts).toEqual(new Map([[newName, textOf(saved)]]))
    expect(saves).toHaveLength(1)
    expect(attempts).toBe(published ? 1 : 2)
  }).pipe(Effect.provide(fixedRandomIds([newId], [newRoot.id.device, otherEntry.id.device]))),
)

it.effect("returns the whole failed creation, illegal lineup and occupied-name answers", () =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const failed = yield* buildProgram({ ...memory.store, create: () => Effect.fail(prepareFailed) })
    expect(yield* Effect.result(failed.program.startGame(newId, startSetup))).toEqual(Result.fail(new NotSaved({ refusal: prepareFailed })))
    expect(yield* Ref.get(failed.held)).toEqual(HashMap.empty())
    expect(memory.texts).toEqual(new Map())
    expect(yield* Effect.result(failed.program.startGame(newId, badSetup))).toEqual(Result.fail(new IllegalLineup({
      setup: newRoot.id, version: newRoot.id, team: Team.enums.HomeTeam,
      reason: IllegalLineupReason.enums.DuplicateBatter,
    })))
    const taken = memoryFiles([[newName, initialText]])
    const { program, held } = yield* buildProgram(taken.store)
    expect(yield* Effect.result(program.startGame(newId, startSetup))).toEqual(Result.fail(new GameNameTaken({ name: newName })))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(taken.texts).toEqual(new Map([[newName, initialText]]))
    expect(taken.saves).toHaveLength(1)
  }),
)

it.effect("creates a game beside an unreadable file and uses the filtered name on disk", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const setup = teamIds("DÉ ET /K", "BÁa L/")
    const { program } = yield* buildProgram({
      ...memory.store,
      read: (name) => name === initialName
        ? Effect.fail(new GameFileNotPlain({ name })) : memory.store.read(name),
    })
    const expected = { ...newRoot, act: { _tag: EntryKind.enums.Setup, game: newId, setup } }
    expect(yield* program.startGame(newId, setup)).toEqual({
      _tag: SavedKind.enums.GameStarted, game: folded(expected),
    })
    expect(memory.texts).toEqual(new Map([
      [initialName, initialText], [newName, textOf(expected)],
    ]))
  }),
)

it.effect.each([false, true])("checks saved-act, earlier-proposal and start answers after removal %s", (removed) =>
  Effect.gen(function* () {
    const savedText = textOf(root, firstEntry)
    const originalStart = { _tag: SavedKind.enums.GameStarted, game: folded(root) }
    const commit = memoryFiles([[initialName, savedText]])
    const proposal = memoryFiles([[initialName, savedText]])
    const start = memoryFiles([[initialName, savedText]])
    const committing = yield* buildProgram(commit.store)
    const proposing = yield* buildProgram(proposal.store,
      RandomIds.of({ game: fixtureIds.game, act: Effect.succeed(otherEntry.id.device) }))
    const starting = yield* buildProgram(start.store)
    for (const [memory, { program }] of [[commit, committing], [proposal, proposing], [start, starting]] as const) {
      yield* program.openGame(gameId)
      if (removed) memory.texts.delete(initialName)
      else memory.texts.set(initialName, initialText)
    }
    const earlier = [firstEntry.id.device]
    expect(yield* Effect.result(committing.program.commitAct(gameId, firstIntent, firstEntry))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Effect.result(proposing.program.proposeAct(gameId, firstIntent, earlier))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Effect.result(starting.program.startGame(gameId, startSetup))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(committing.held)).toEqual(HashMap.empty())
    expect(yield* Ref.get(proposing.held)).toEqual(HashMap.empty())
    expect(yield* Ref.get(starting.held)).toEqual(HashMap.empty())
    expect([commit.saves, proposal.saves, start.saves]).toEqual([[], [], []])
    if (removed) {
      const missing = Result.fail(new GameNotFound({ files: [] }))
      expect(yield* Effect.result(committing.program.commitAct(gameId, firstIntent, firstEntry))).toEqual(missing)
      expect(yield* Effect.result(proposing.program.proposeAct(gameId, firstIntent, earlier))).toEqual(missing)
      const recreated = { ...newRoot, act: { _tag: EntryKind.enums.Setup, game: gameId, setup: startSetup } }
      expect(yield* starting.program.startGame(gameId, startSetup)).toEqual({
        _tag: SavedKind.enums.GameStarted, game: folded(recreated),
      })
      expect(start.texts).toEqual(new Map([[fileName("det-bal-fixtureg.jsonl"), textOf(recreated)]]))
    } else {
      expect(yield* committing.program.commitAct(gameId, firstIntent, firstEntry)).toEqual(actAnswer(firstEntry, root))
      expectActProposal(yield* proposing.program.proposeAct(gameId, firstIntent, earlier), otherEntry, root)
      expect(yield* starting.program.startGame(gameId, startSetup)).toEqual(originalStart)
      expect(commit.texts.get(initialName)).toBe(savedText)
      expect([commit.saves.length, proposal.saves.length, start.saves.length]).toEqual([1, 0, 0])
    }
  }),
)

it.effect("checks a cached open file again before confirming a repeated start", () =>
  Effect.gen(function* () {
    const { store, texts } = memoryFiles()
    const { program } = yield* buildProgram(store)
    yield* program.openGame(gameId)
    texts.delete(initialName)
    expect(yield* Effect.result(store.read(initialName))).toEqual(Result.fail(new GameFileMissing({ name: initialName })))
    expect(yield* Effect.result(program.startGame(gameId, startSetup))).toEqual(Result.fail(new SaveUnclear()))
  }),
)
