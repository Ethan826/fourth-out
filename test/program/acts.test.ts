import { assert, expect, it } from "@effect/vitest"
import { Effect, HashMap, Option, Predicate, Ref, Result } from "effect"
import {
  GameFileChanged, GameFileFailed, GameFileNotPlain, GameFileOperation,
  GameFileUncertain, GameTextNotUnicode,
} from "../../src/domain/game-file-errors.ts"
import {
  NotSaved, SaveUnclear, ViewOutOfDate,
} from "../../src/domain/game-store-refusals.ts"
import { DeviceId, EntryKind, RetractionCause } from "../../src/domain/ledger.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { RandomIds, RandomIdsUnavailable } from "../../src/domain/random-ids.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { encodeLedger } from "../../src/format/handoff/index.ts"
import { EntryNotEncodable } from "../../src/format/handoff/errors.ts"
import { intents, thrown } from "../features/propose-fixtures.ts"
import { fixedRandomIds } from "../runtime/fixed-ids.ts"
import { ref } from "../support/ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import {
  actAnswer, buildProgram, expectActProposal, firstEntry, firstIntent, folded, gameId, initialName,
  initialText, memoryFiles, nextEntry, otherEntry, root, startSetup,
  textOf,
} from "./fixtures.ts"

const oldView = new ViewOutOfDate({ game: folded(root, firstEntry) })
const savedFirst = actAnswer(firstEntry, root)
const alreadyFirst = { _tag: SavedKind.enums.AlreadySaved, entry: firstEntry }
const noEarlier: ReadonlyArray<DeviceId> = []
const identifiers = fixedRandomIds([gameId], [
  firstEntry.id.device, otherEntry.id.device, nextEntry.id.device,
])

it.effect("gives equal taps independent identifiers and records both after a retry", () =>
  Effect.gen(function* () {
    const ids = yield* RandomIds
    const { texts, saves, store } = memoryFiles()
    const { program } = yield* buildProgram(store, ids)
    const first = expectActProposal(yield* program.proposeAct(gameId, firstIntent, noEarlier), firstEntry, root)
    const other = expectActProposal(yield* program.proposeAct(gameId, firstIntent, noEarlier), otherEntry, root)
    expect(yield* program.commitAct(gameId, firstIntent, first)).toEqual(savedFirst)
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, other))).toEqual(Result.fail(oldView))
    const retry = expectActProposal(yield* program.proposeAct(gameId, firstIntent, [other.id.device]), nextEntry, root, firstEntry)
    expect(yield* program.commitAct(gameId, firstIntent, retry)).toEqual(actAnswer(nextEntry, root, firstEntry))
    expect(texts.get(initialName)).toBe(textOf(root, firstEntry, nextEntry))
    expect(saves).toEqual([
      { name: initialName, before: initialText, after: textOf(root, firstEntry) },
      { name: initialName, before: textOf(root, firstEntry), after: textOf(root, firstEntry, nextEntry) },
    ])
  }).pipe(Effect.provide(identifiers)),
)

it.effect("returns the same random failure for game IDs, proposals and starts without changes", () =>
  Effect.gen(function* () {
    const failure = new RandomIdsUnavailable({ detail: "unavailable" })
    const ids = RandomIds.of({ game: Effect.fail(failure), act: Effect.fail(failure) })
    const existing = memoryFiles()
    const { program, held } = yield* buildProgram(existing.store, ids)
    const empty = memoryFiles([])
    const fresh = yield* buildProgram(empty.store, ids)
    expect(yield* Effect.result(program.newGameId)).toEqual(Result.fail(failure))
    expect(yield* Effect.result(program.proposeAct(gameId, firstIntent, noEarlier))).toEqual(Result.fail(failure))
    expect(yield* Effect.result(fresh.program.startGame(gameId, startSetup))).toEqual(Result.fail(failure))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(yield* Ref.get(fresh.held)).toEqual(HashMap.empty())
    expect(existing.texts).toEqual(new Map([[initialName, initialText]]))
    expect(empty.texts).toEqual(new Map())
    expect([existing.saves, empty.saves]).toEqual([[], []])
  }),
)

it.effect("finds the first of two earlier proposals, and retries when neither is saved", () =>
  Effect.gen(function* () {
    const earlier = [firstEntry.id.device, otherEntry.id.device]
    const saved = memoryFiles([[initialName, textOf(root, firstEntry)]])
    const absent = memoryFiles()
    const confirmed = yield* buildProgram(saved.store)
    const { program } = yield* buildProgram(absent.store, RandomIds.of({
      game: Effect.succeed(gameId), act: Effect.succeed(nextEntry.id.device),
    }))
    expect(yield* confirmed.program.proposeAct(gameId, firstIntent, earlier)).toEqual(alreadyFirst)
    expectActProposal(yield* program.proposeAct(gameId, firstIntent, earlier),
      { ...firstEntry, id: ref("2@third") }, root)
    expect([saved.saves, absent.saves]).toEqual([[], []])
  }),
)

it.effect("uses the folded head when file lines are out of order", () =>
  Effect.gen(function* () {
    const before = textOf(firstEntry, root)
    const { store, texts, saves } = memoryFiles([[initialName, before]])
    const { program } = yield* buildProgram(store)
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, otherEntry))).toEqual(Result.fail(oldView))
    expect(yield* program.commitAct(gameId, firstIntent, nextEntry)).toEqual(actAnswer(nextEntry, root, firstEntry))
    const after = textOf(root, firstEntry, nextEntry)
    expect(saves).toEqual([{ name: initialName, before, after }])
    expect(texts.get(initialName)).toBe(after)
  }),
)

it.effect("retries a commit from file after restarting and can undo an earlier act", () =>
  Effect.gen(function* () {
    const { store, texts, saves } = memoryFiles()
    const first = yield* buildProgram(store)
    const proposal = expectActProposal(yield* first.program.proposeAct(gameId, firstIntent, noEarlier), firstEntry, root)
    const beforeWrite = yield* buildProgram(store)
    expect(yield* beforeWrite.program.commitAct(gameId, firstIntent, proposal)).toEqual(savedFirst)
    const afterWrite = yield* buildProgram(store, RandomIds.of({
      game: Effect.succeed(gameId), act: Effect.succeed(otherEntry.id.device),
    }))
    expect(yield* afterWrite.program.commitAct(gameId, firstIntent, proposal)).toEqual(savedFirst)
    expect(saves).toHaveLength(1)
    expect(texts.get(initialName)).toBe(textOf(root, firstEntry))
    const undo = { _tag: intents.Undo }
    const expected = {
      id: ref("3@second"), parents: [firstEntry.id],
      act: { _tag: EntryKind.enums.Retract, target: firstEntry.id, cause: RetractionCause.enums.Undo },
    }
    const undone = expectActProposal(yield* afterWrite.program.proposeAct(gameId, undo, noEarlier), expected, root, firstEntry)
    expect(yield* afterWrite.program.commitAct(gameId, undo, undone)).toEqual(actAnswer(expected, root, firstEntry))
    expect(texts.get(initialName)).toBe(textOf(root, firstEntry, expected))
    expect(saves).toHaveLength(2)
  }),
)

const failed = new GameFileFailed({
  operation: GameFileOperation.enums.Prepare, detail: "write refused",
})
const uncertain = new GameFileUncertain({ name: initialName, detail: "after rename" })
const changed = new GameFileChanged({ name: initialName })
const notPlain = new GameFileNotPlain({ name: initialName })
const notUnicode = new GameTextNotUnicode({ name: initialName })

it.effect.each([
  { error: changed, answer: new SaveUnclear(), closes: true },
  { error: notPlain, answer: new SaveUnclear(), closes: true },
  { error: uncertain, answer: new SaveUnclear(), closes: true },
  { error: failed, answer: new NotSaved({ refusal: failed }), closes: false },
  { error: notUnicode, answer: new NotSaved({ refusal: notUnicode }), closes: false },
])("classifies $error and preserves the pre-write file", ({ error, answer, closes }) =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    let calls = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      replace: () => Effect.suspend(() => {
        calls += 1
        return Effect.fail(error)
      }),
    })
    yield* program.openGame(gameId)
    const before = yield* Ref.get(held)
    const reads = memory.reads.length
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, firstEntry))).toEqual(Result.fail(answer))
    expect(yield* Ref.get(held)).toEqual(closes ? HashMap.empty() : before)
    expect(memory.texts.get(initialName)).toBe(initialText)
    expect(memory.reads).toHaveLength(reads)
    expect(memory.saves).toEqual([])
    expect(calls).toBe(1)
  }),
)

it.effect("leaves the game held and makes no write when strict encoding refuses a pitch", () =>
  Effect.gen(function* () {
    const { store, texts, saves, reads } = memoryFiles()
    const { program, held } = yield* buildProgram(store)
    const plain = thrown(PitchOutcome.enums.Ball)
    assert(Predicate.isTagged(plain, intents.Pitch))
    const intent = { ...plain, pitch: { ...plain.pitch, extra: true } }
    const attemptedPitch = { ...intent.pitch, divergence: Option.none() }
    const expected: GameEntry = {
      ...firstEntry,
      act: {
        _tag: EntryKind.enums.Record, anchor: root.id,
        events: [attemptedPitch],
      },
    }
    const entry = expectActProposal(yield* program.proposeAct(gameId, intent, noEarlier), expected, root)
    const independentlyEncoded = encodeLedger([root, expected])
    assert(Result.isFailure(independentlyEncoded))
    expect(independentlyEncoded.failure).toBeInstanceOf(EntryNotEncodable)
    expect(independentlyEncoded.failure.index).toBe(1)
    const before = yield* Ref.get(held)
    const readCount = reads.length
    expect(yield* Effect.result(program.commitAct(gameId, intent, entry)))
      .toEqual(Result.fail(new NotSaved({ refusal: independentlyEncoded.failure })))
    expect(yield* Ref.get(held)).toEqual(before)
    expect(reads).toHaveLength(readCount)
    expect(texts.get(initialName)).toBe(initialText)
    expect(saves).toEqual([])
  }),
)
