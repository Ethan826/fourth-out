import { expect, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, HashMap, Option, Ref, Result } from "effect"
import {
  GameFileFailed, GameFileMissing, GameFileNotPlain, GameFileOperation,
} from "../../src/domain/game-file-errors.ts"
import {
  GameDoesNotFold, GameInSeveralFiles, GameNotFound, SaveUnclear,
} from "../../src/domain/game-store-refusals.ts"
import { HandoffProblem } from "../../src/domain/handoff-problem.ts"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import { MissingParent, MissingReference, SetupMissing } from "../../src/features/fold.ts"
import { ReceivedDoesNotFold } from "../../src/features/receive.ts"
import {
  HandoffEmpty, HandoffIncomplete, HandoffLineRefused, NewerFormatVersion, NotHandoffFile,
} from "../../src/format/handoff/errors.ts"
import { fileName } from "../runtime/fixtures.ts"
import {
  buildProgram, expectActProposal, firstEntry, firstIntent, folded, gameId, initialName,
  initialText, memoryFiles, nextEntry, root, textOf,
} from "./fixtures.ts"
import { crlf, firstText, heldImage } from "./receive-fixtures.ts"

const header = '{"format":"fourth-out","version":1}'
const broken = { ...firstEntry, parents: [] }
const brokenFold = new GameDoesNotFold({ refusals: [new MissingParent({ entry: broken.id })] })
const otherName = fileName("other.jsonl")
const readError = new GameFileNotPlain({ name: otherName })
const listError = new GameFileFailed({ operation: GameFileOperation.enums.List, detail: "unavailable" })
const validCountMissingReferences = new ReceivedDoesNotFold({ refusals: [
  new MissingReference({ entry: nextEntry.id, role: ReferenceRole.enums.Parent, missing: firstEntry.id }),
  new MissingReference({ entry: nextEntry.id, role: ReferenceRole.enums.Anchor, missing: firstEntry.id }),
] })

it.effect("rejects each invalid handoff while another game call holds the store permit", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const entered = yield* Deferred.make<undefined>()
    const release = yield* Deferred.make<undefined>()
    let listCalls = 0
    const { program } = yield* buildProgram({
      ...memory.store,
      list: Effect.gen(function* () {
        listCalls += 1
        yield* Deferred.succeed(entered, undefined)
        yield* Deferred.await(release)
        return yield* memory.store.list
      }),
    })
    const opening = yield* Effect.forkChild(program.openGame(gameId))
    yield* Deferred.await(entered)
    const malformed = [
      { text: "", refusal: new NotHandoffFile() },
      { text: "not a header\n", refusal: new NotHandoffFile() },
      { text: '{"format":"fourth-out","version":2}\n', refusal: new NewerFormatVersion({ found: 2, supported: 1 }) },
      { text: initialText.replace('{"entries":1}\n', ""), refusal: new HandoffIncomplete({ stated: Option.none(), found: 1 }) },
      { text: `${header}\n{"entries":0}\n`, refusal: new HandoffEmpty() },
      { text: `${header}\n{\n{"entries":1}\n`, refusal: new HandoffLineRefused({
        lineNumber: 2, problem: HandoffProblem.enums.BrokenJson, reason: Option.none(),
      }) },
      { text: `${header}\n{"entries":1}\n`, refusal: new HandoffIncomplete({ stated: Option.some(1), found: 0 }) },
      { text: textOf(root, nextEntry), refusal: validCountMissingReferences },
      { text: textOf(firstEntry), refusal: new ReceivedDoesNotFold({ refusals: [
        new MissingReference({ entry: firstEntry.id, role: ReferenceRole.enums.Parent, missing: root.id }),
        new MissingReference({ entry: firstEntry.id, role: ReferenceRole.enums.Anchor, missing: root.id }),
        new SetupMissing(),
      ] }) },
    ]
    for (const { text, refusal } of malformed) {
      expect(yield* Effect.result(program.receiveGame(text))).toEqual(Result.fail(refusal))
    }
    expect(listCalls).toBe(1)
    expect(memory.reads).toEqual([])
    expect(memory.saves).toEqual([])
    yield* Deferred.succeed(release, undefined)
    expect(yield* Fiber.join(opening)).toEqual(folded(root))
  }),
)

it.effect("serves held opening and proposal after removal, then closes on a new commit", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const { program, held } = yield* buildProgram(memory.store)
    yield* program.openGame(gameId)
    memory.texts.delete(initialName)
    expect(yield* Effect.result(program.openGame(gameId))).toEqual(Result.succeed(folded(root)))
    const proposal = expectActProposal(yield* program.proposeAct(gameId, firstIntent, []), firstEntry, root)
    expect(memory.reads).toEqual([initialName])
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, proposal))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    const missing = Result.fail(new GameNotFound({ files: [] }))
    expect(yield* Effect.result(program.openGame(gameId))).toEqual(missing)
    expect(yield* Effect.result(program.proposeAct(gameId, firstIntent, []))).toEqual(missing)
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, proposal))).toEqual(missing)
    expect(yield* Effect.result(program.handoffFile(gameId))).toEqual(missing)
  }),
)

it.effect("opens a closed CRLF file, checks it twice, and returns its exact text", () =>
  Effect.gen(function* () {
    const text = crlf(initialText)
    const memory = memoryFiles([[initialName, text]])
    const { program, held } = yield* buildProgram(memory.store)
    expect(yield* Effect.result(program.handoffFile(gameId))).toEqual(Result.succeed(text))
    expect(memory.reads).toEqual([initialName, initialName])
    expect(memory.saves).toEqual([])
    expect(yield* Ref.get(held)).toEqual(heldImage(initialName, text, root))
  }),
)

it.effect("preserves every refusal of opening a closed game for handoff", () =>
  Effect.gen(function* () {
    const duplicate = memoryFiles([[initialName, initialText], [otherName, initialText]])
    const brokenGame = memoryFiles([[initialName, textOf(root, broken)]])
    const missing = memoryFiles([[initialName, "no header"], [otherName, initialText]])
    const cases = [
      { store: duplicate.store, refusal: new GameInSeveralFiles({ names: [initialName, otherName] }) },
      { store: brokenGame.store, refusal: brokenFold },
      {
        store: { ...missing.store, read: (name: typeof initialName) => name === otherName
          ? Effect.fail(readError) : missing.store.read(name) },
        refusal: new GameNotFound<NotHandoffFile | GameFileNotPlain>({
          files: [{ name: initialName, refusal: new NotHandoffFile() }, { name: otherName, refusal: readError }],
        }),
      },
      { store: { ...duplicate.store, list: Effect.fail(listError) }, refusal: listError },
    ]
    for (const { store, refusal } of cases) {
      const { program, held } = yield* buildProgram(store)
      expect(yield* Effect.result(program.handoffFile(gameId))).toEqual(Result.fail(refusal))
      expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    }
  }),
)

it.effect("closes a handoff over an older file or a read failure only on the second stage", () =>
  Effect.gen(function* () {
    const heldFile = memoryFiles([[initialName, firstText]])
    const opened = yield* buildProgram(heldFile.store)
    yield* opened.program.openGame(gameId)
    heldFile.texts.set(initialName, initialText)
    expect(yield* Effect.result(opened.program.handoffFile(gameId))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(opened.held)).toEqual(HashMap.empty())
    const memory = memoryFiles()
    let reads = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      read: (name) => Effect.suspend(() => {
        reads += 1
        return reads === 2 ? Effect.fail(new GameFileMissing({ name })) : memory.store.read(name)
      }),
    })
    expect(yield* Effect.result(program.handoffFile(gameId))).toEqual(Result.fail(new SaveUnclear()))
    expect(reads).toBe(2)
    expect(memory.reads).toEqual([initialName])
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect([memory.saves, heldFile.saves]).toEqual([[], []])
  }),
)
