import { expect, it } from "@effect/vitest"
import { Effect, HashMap, Ref, Result } from "effect"
import { GameFileNotPlain } from "../../src/domain/game-file-errors.ts"
import {
  GameDoesNotFold, GameInSeveralFiles, GameNameTaken, SaveUnclear, ViewOutOfDate,
} from "../../src/domain/game-store-refusals.ts"
import { GameId } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { decideCorrect } from "../../src/features/decide.ts"
import { MissingParent, MultipleRoots } from "../../src/features/fold.ts"
import { LedgersDoNotJoin } from "../../src/features/receive.ts"
import { fixedRandomIds } from "../runtime/fixed-ids.ts"
import { fileName } from "../runtime/fixtures.ts"
import { success } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import {
  actAnswer, badSetup, buildProgram, expectActProposal, firstEntry, firstIntent,
  folded, gameId, initialName, initialText, memoryFiles, nextEntry, otherEntry, root, teamIds, textOf,
} from "./fixtures.ts"
import {
  crlf, firstText, forkRefusal, forkText, heldImage, nextText, receipt, receivedName,
} from "./receive-fixtures.ts"

const otherName = fileName("second.jsonl")
const corrected = success(decideCorrect([root], firstEntry.id.device, root.id, {
  _tag: EntryKind.enums.Setup, setup: teamIds("SEA", "OAK"),
})).entry
const refusedRoot = {
  ...root, act: { _tag: EntryKind.enums.Setup, game: gameId, setup: badSetup },
}

it.effect.each([
  { label: "new", name: receivedName, entries: [root] as const },
  { label: "corrected", name: fileName("sea-oak-fixtureg.jsonl"), entries: [root, corrected] as const },
  { label: "refused setup", name: receivedName, entries: [refusedRoot] as const },
])("creates and opens a $label receipt under the setup in force", ({ name, entries }) =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const { program, held } = yield* buildProgram(memory.store)
    const [first, ...rest] = entries
    const text = textOf(first, ...rest)
    expect(yield* Effect.result(program.receiveGame(text))).toEqual(Result.succeed(receipt(entries.length, ...entries)))
    expect(memory.texts).toEqual(new Map([[name, text]]))
    expect(memory.saves).toEqual([{ name, before: undefined, after: text }])
    expect(yield* Ref.get(held)).toEqual(heldImage(name, text, ...entries))
    expect(yield* program.listGames).toEqual([{ name, result: Result.succeed(folded(...entries)) }])
    const fresh = yield* buildProgram(memory.store)
    expect(yield* Effect.result(fresh.program.openGame(gameId))).toEqual(Result.succeed(folded(...entries)))
  }),
)

it.effect("fails on an occupied receipt name and keeps the other game's bytes", () =>
  Effect.gen(function* () {
    const occupied = textOf({ ...refusedRoot, act: { ...refusedRoot.act, game: otherGame } })
    const memory = memoryFiles([[receivedName, occupied]])
    const { program, held } = yield* buildProgram(memory.store)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.fail(new GameNameTaken({ name: receivedName })))
    expect(memory.texts).toEqual(new Map([[receivedName, occupied]]))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
  }),
)

const otherGame = GameId.make("other-game")

const copies = [
  { copy: "more", incoming: nextText, added: 1, entries: [root, firstEntry, nextEntry] as const },
  { copy: "same", incoming: firstText, added: 0, entries: [root, firstEntry] as const },
  { copy: "older", incoming: firstText, added: 0, entries: [root, firstEntry, nextEntry] as const },
  { copy: "setup only", incoming: initialText, added: 0, entries: [root, firstEntry] as const },
]

it.effect.each(copies.flatMap((copy) => [false, true].map((open) => ({ ...copy, open }))))(
  "joins a $copy copy with open state $open",
  ({ copy, open, incoming, added, entries }) => Effect.gen(function* () {
    const before = copy === "older" ? nextText : firstText
    const [first, ...rest] = entries
    const after = textOf(first, ...rest)
    const memory = memoryFiles([[initialName, before]])
    const { program, held } = yield* buildProgram(memory.store)
    if (open) yield* program.openGame(gameId)
    expect(yield* Effect.result(program.receiveGame(incoming))).toEqual(Result.succeed(receipt(added, ...entries)))
    expect(memory.texts).toEqual(new Map([[initialName, after]]))
    expect(memory.saves).toEqual(added === 0 ? [] : [{ name: initialName, before, after }])
    expect(yield* Ref.get(held)).toEqual(heldImage(initialName, after, ...entries))
  }),
)

it.effect("counts a repeated setup line as one existing entry", () =>
  Effect.gen(function* () {
    const before = textOf(root, root)
    const memory = memoryFiles([[initialName, before]])
    const { program } = yield* buildProgram(memory.store)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(1, root, firstEntry)))
    expect(memory.saves).toEqual([{ name: initialName, before, after: firstText }])
    expect(memory.texts).toEqual(new Map([[initialName, firstText]]))
  }),
)

it.effect("continues from the received head and refuses a proposal made before receipt", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const { program } = yield* buildProgram(memory.store, yield* RandomIds)
    const stale = expectActProposal(yield* program.proposeAct(gameId, firstIntent, []), otherEntry, root)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(1, root, firstEntry)))
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, stale))).toEqual(Result.fail(new ViewOutOfDate({
      game: folded(root, firstEntry),
    })))
    const next = expectActProposal(yield* program.proposeAct(gameId, firstIntent, []), nextEntry, root, firstEntry)
    expect(next.parents).toEqual([firstEntry.id])
    expect(next.id.counter).toBe(3)
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, next))).toEqual(Result.succeed(actAnswer(nextEntry, root, firstEntry)))
    expect(memory.texts).toEqual(new Map([[initialName, nextText]]))
  }).pipe(Effect.provide(fixedRandomIds([gameId], [otherEntry.id.device, nextEntry.id.device]))),
)

it.effect("closes an image over a restored older file and counts the retry from disk", () =>
  Effect.gen(function* () {
    const memory = memoryFiles([[initialName, nextText]])
    const { program, held } = yield* buildProgram(memory.store)
    yield* program.openGame(gameId)
    memory.texts.set(initialName, initialText)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.saves).toEqual([])
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(1, root, firstEntry)))
    expect(memory.saves).toEqual([{ name: initialName, before: initialText, after: firstText }])
  }),
)

it.effect.each([
  { incoming: initialText, entries: [root] as const, replaces: 0 },
  { incoming: firstText, entries: [root, firstEntry] as const, replaces: 1 },
])("closes over a missing file after $replaces replacement attempts, then recreates", ({ incoming, entries, replaces }) =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const { program, held } = yield* buildProgram(memory.store)
    yield* program.openGame(gameId)
    memory.texts.delete(initialName)
    expect(yield* Effect.result(program.receiveGame(incoming))).toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.texts).toEqual(new Map())
    const attempts = replaces === 0 ? [] : [{ name: initialName, before: initialText, after: incoming }]
    expect(memory.saves).toEqual(attempts)
    expect(yield* Effect.result(program.receiveGame(incoming))).toEqual(Result.succeed(receipt(entries.length, ...entries)))
    expect(memory.saves).toEqual([...attempts, { name: receivedName, before: undefined, after: incoming }])
    expect(memory.texts).toEqual(new Map([[receivedName, incoming]]))
  }),
)

it.effect.each([false, true])("refuses a fork before comparison with open state %s", (open) =>
  Effect.gen(function* () {
    const memory = memoryFiles([[initialName, firstText]])
    const { program, held } = yield* buildProgram(memory.store)
    if (open) yield* program.openGame(gameId)
    const before = yield* Ref.get(held)
    const readCount = memory.reads.length
    expect(yield* Effect.result(program.receiveGame(forkText))).toEqual(Result.fail(forkRefusal))
    expect(memory.reads.slice(readCount)).toEqual([initialName])
    expect(memory.saves).toEqual([])
    expect(memory.texts).toEqual(new Map([[initialName, firstText]]))
    expect(yield* Ref.get(held)).toEqual(before)
  }),
)

it.effect("refuses two setup roots with the same game ID", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const { program, held } = yield* buildProgram(memory.store)
    const alternate = { ...root, id: ref("1@other") }
    expect(yield* Effect.result(program.receiveGame(textOf(alternate)))).toEqual(Result.fail(new LedgersDoNotJoin({
      refusals: [new MultipleRoots({ roots: [root.id, alternate.id] })],
    })))
    expect(memory.reads).toEqual([initialName])
    expect(memory.saves).toEqual([])
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
  }),
)

it.effect("refuses a duplicate including a broken game and a standalone broken game", () =>
  Effect.gen(function* () {
    const broken = { ...firstEntry, parents: [] }
    const badText = textOf(root, broken)
    const memory = memoryFiles()
    const { program, held } = yield* buildProgram(memory.store)
    yield* program.openGame(gameId)
    memory.texts.set(otherName, badText)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.fail(new GameInSeveralFiles({
      names: [initialName, otherName],
    })))
    expect(yield* Ref.get(held)).toEqual(heldImage(initialName, initialText, root))
    expect(memory.texts).toEqual(new Map([[initialName, initialText], [otherName, badText]]))
    const alone = memoryFiles([[otherName, badText]])
    const fresh = yield* buildProgram(alone.store)
    expect(yield* Effect.result(fresh.program.receiveGame(firstText))).toEqual(Result.fail(new GameDoesNotFold({
      refusals: [new MissingParent({ entry: broken.id })],
    })))
    expect(yield* Ref.get(fresh.held)).toEqual(HashMap.empty())
    expect(alone.texts).toEqual(new Map([[otherName, badText]]))
    expect([memory.saves, alone.saves]).toEqual([[], []])
  }),
)

it.effect.each([false, true])("receives beside an unrelated bad file, readable %s", (readable) =>
  Effect.gen(function* () {
    const badText = readable ? "no header" : initialText
    const memory = memoryFiles([[otherName, badText], [initialName, initialText]])
    const { program } = yield* buildProgram({
      ...memory.store,
      read: (name) => name === otherName && !readable
        ? Effect.fail(new GameFileNotPlain({ name })) : memory.store.read(name),
    })
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(1, root, firstEntry)))
    expect(memory.saves).toEqual([{ name: initialName, before: initialText, after: firstText }])
    expect(memory.texts).toEqual(new Map([[otherName, badText], [initialName, firstText]]))
  }),
)

it.effect("normalizes incoming spelling but compares and preserves existing spelling", () =>
  Effect.gen(function* () {
    const incoming = `\uFEFF${crlf(textOf(nextEntry, root, firstEntry)).slice(0, -2)}`
    const memory = memoryFiles([])
    const fresh = yield* buildProgram(memory.store)
    expect(yield* Effect.result(fresh.program.receiveGame(incoming))).toEqual(Result.succeed(receipt(3, root, firstEntry, nextEntry)))
    expect(memory.texts).toEqual(new Map([[receivedName, nextText]]))
    const before = crlf(firstText)
    const existing = memoryFiles([[initialName, before]])
    const { program } = yield* buildProgram(existing.store)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(0, root, firstEntry)))
    expect(existing.texts).toEqual(new Map([[initialName, before]]))
    expect(existing.saves).toEqual([])
    expect(yield* Effect.result(program.receiveGame(incoming))).toEqual(Result.succeed(receipt(1, root, firstEntry, nextEntry)))
    expect(existing.saves).toEqual([{ name: initialName, before, after: nextText }])
    expect(existing.texts).toEqual(new Map([[initialName, nextText]]))
  }),
)
