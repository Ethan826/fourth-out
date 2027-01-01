import { expect, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, HashMap, Ref, Result } from "effect"
import {
  GameFileFailed, GameFileNotPlain, GameFileOperation,
} from "../../src/domain/game-file-errors.ts"
import { GameFiles } from "../../src/domain/game-files.ts"
import {
  GameDoesNotFold, GameInSeveralFiles, GameNotFound, SaveUnclear,
} from "../../src/domain/game-store-refusals.ts"
import { Half, Team, type GameSetup } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { ExportRecordKind } from "../../src/domain/export.ts"
import { PlayerName } from "../../src/domain/players.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { ExportOfInconsistentGame, ExportOfRefusedSetup } from "../../src/features/export.ts"
import { MissingParent } from "../../src/features/fold.ts"
import type { planRetrosheetFile } from "../../src/features/retrosheet-file.ts"
import { NotHandoffFile } from "../../src/format/handoff/errors.ts"
import { RetrosheetFieldRefused } from "../../src/format/retrosheet/errors.ts"
import { makeGameProgram } from "../../src/program/game-program.ts"
import type { OpenGames } from "../../src/program/game-session.ts"
import { fileName } from "../runtime/fixtures.ts"
import { extend, ledgerOf } from "../support/export.ts"
import { comment, strikeout } from "../support/plays.ts"
import {
  calledPlays, emptyPartialLine, fileHeader, homeGame, omitted, openingText,
  partial, whole, withHome,
} from "../support/retrosheet-file.ts"
import { eventRef } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { calledForWeather, prefixA } from "../support/worked/section-13-8.ts"
import {
  badSetup, buildProgram, firstEntry, fixtureIds, gameId, initialName,
  initialText, memoryFiles, root, startSetup, textOf,
} from "./fixtures.ts"
import { firstText } from "./receive-fixtures.ts"

const setupOnlyAnswer = {
  name: "BAL201404010-partial.txt",
  status: partial(false, 0, { inning: 1, half: Half.enums.Top, outs: 0 }),
  leftOut: [],
  text: openingText() + emptyPartialLine,
}

it.effect.each([
  { number: 0, id: "bal201404010" },
  { number: 1, id: "bal201404011" },
  { number: 2, id: "bal201404012" },
])("writes the whole finished file for game $number", ({ number, id }) =>
  Effect.gen(function* () {
    const game = gameOf([withHome("bal"), ...prefixA.slice(1)])
    const saved = textOf(...game.entries)
    const memory = memoryFiles([[initialName, saved]])
    const { program } = yield* buildProgram(memory.store)
    expect(yield* Effect.result(program.retrosheetFile(gameId, {
      ...fileHeader, number,
    }))).toEqual(Result.succeed({
      name: `${id}.txt`, status: whole,
      leftOut: [omitted("33@A#0", calledForWeather)],
      text: openingText(id, "bal", number) + calledPlays,
    }))
    expect(memory.saves).toEqual([])
    expect([...memory.texts]).toEqual([[initialName, saved]])
  }),
)

it.effect("refuses a changed comparison, closes the game, and writes nothing", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const { program, held } = yield* buildProgram(memory.store)
    yield* program.openGame(gameId)
    memory.texts.set(initialName, firstText)
    expect(yield* Effect.result(program.retrosheetFile(gameId, fileHeader)))
      .toEqual(Result.fail(new SaveUnclear()))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.saves).toEqual([])
    expect([...memory.texts]).toEqual([[initialName, firstText]])
  }),
)

it.effect("preserves all open refusals and leaves the game closed", () =>
  Effect.gen(function* () {
    const otherName = fileName("other.jsonl")
    const broken = { ...firstEntry, parents: [] }
    const duplicate = memoryFiles([[initialName, initialText], [otherName, initialText]])
    const unfolds = memoryFiles([[initialName, textOf(root, broken)]])
    const unreadable = memoryFiles([[initialName, "no header"], [otherName, initialText]])
    const readError = new GameFileNotPlain({ name: otherName })
    const listError = new GameFileFailed({
      operation: GameFileOperation.enums.List, detail: "unavailable",
    })
    const cases = [
      { memory: duplicate, store: duplicate.store,
        refusal: new GameInSeveralFiles({ names: [initialName, otherName] }) },
      { memory: unfolds, store: unfolds.store, refusal: new GameDoesNotFold({
        refusals: [new MissingParent({ entry: firstEntry.id })],
      }) },
      { memory: unreadable,
        store: { ...unreadable.store, read: (name: typeof initialName) =>
          name === otherName ? Effect.fail(readError) : unreadable.store.read(name) },
        refusal: new GameNotFound<NotHandoffFile | GameFileNotPlain>({ files: [
          { name: initialName, refusal: new NotHandoffFile() },
          { name: otherName, refusal: readError },
        ] }) },
      { memory: duplicate, store: { ...duplicate.store, list: Effect.fail(listError) },
        refusal: listError },
    ]
    for (const { memory, store, refusal } of cases) {
      const { program, held } = yield* buildProgram(store)
      expect(yield* Effect.result(program.retrosheetFile(gameId, fileHeader)))
        .toEqual(Result.fail(refusal))
      expect(yield* Ref.get(held)).toEqual(HashMap.empty())
      expect(memory.saves).toEqual([])
    }
  }),
)

it.effect("waits for the game permit and holds it throughout comparison", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const enteredOpen = yield* Deferred.make<undefined>()
    const releaseOpen = yield* Deferred.make<undefined>()
    const enteredCheck = yield* Deferred.make<undefined>()
    const releaseCheck = yield* Deferred.make<undefined>()
    let attempts = 0
    const { program } = yield* buildProgram({
      ...memory.store,
      read: (name) => Effect.gen(function* () {
        attempts += 1
        if (attempts === 1) {
          yield* Deferred.succeed(enteredOpen, undefined)
          yield* Deferred.await(releaseOpen)
        }
        if (attempts === 2) {
          yield* Deferred.succeed(enteredCheck, undefined)
          yield* Deferred.await(releaseCheck)
        }
        return yield* memory.store.read(name)
      }),
    })
    const opening = yield* Effect.forkChild(program.openGame(gameId), { startImmediately: true })
    yield* Deferred.await(enteredOpen)
    const exporting = yield* Effect.forkChild(
      program.retrosheetFile(gameId, fileHeader), { startImmediately: true },
    )
    expect(attempts).toBe(1)
    yield* Deferred.succeed(releaseOpen, undefined)
    yield* Fiber.join(opening)
    yield* Deferred.await(enteredCheck)
    const handingOff = yield* Effect.forkChild(program.handoffFile(gameId), { startImmediately: true })
    expect(attempts).toBe(2)
    yield* Deferred.succeed(releaseCheck, undefined)
    expect(yield* Fiber.join(exporting)).toEqual(setupOnlyAnswer)
    expect(yield* Fiber.join(handingOff)).toBe(initialText)
    expect(memory.reads).toEqual([initialName, initialName, initialName])
    expect(memory.saves).toEqual([])
  }),
)

it.effect("passes replay, setup and writer failures through whole", () =>
  Effect.gen(function* () {
    const visit = Team.enums.VisitingTeam
    const card = startSetup.lineups[visit]
    const [first, ...later] = card.slots
    const brokenName: GameSetup = {
      ...startSetup, lineups: { ...startSetup.lineups, [visit]: {
        ...card, slots: [{ ...first, name: PlayerName.make("D\n1") }, ...later],
      } },
    }
    const refusedSetup = (setup: typeof startSetup) =>
      textOf({ ...root, act: { _tag: EntryKind.enums.Setup, game: gameId, setup } })
    const inconsistent = gameOf(ledgerOf(strikeout("d2")))
    const badComment = gameOf(ledgerOf(comment("ends\nline")))
    const comma = homeGame("B,AL")
    const cases = [
      [textOf(...inconsistent.entries), new ExportOfInconsistentGame({ refused: eventRef("2@A#0") })],
      [refusedSetup(badSetup), new ExportOfRefusedSetup({ setup: root.id, version: root.id })],
      [textOf(...comma.entries), new RetrosheetFieldRefused({ recordIndex: 0, field: "id", reason: "Comma" })],
      [refusedSetup(brokenName), new RetrosheetFieldRefused({ recordIndex: 7, field: "name", reason: "LineBreak" })],
      [textOf(...badComment.entries), new RetrosheetFieldRefused({ recordIndex: 27, field: "text", reason: "LineBreak" })],
    ] as const
    for (const [text, refusal] of cases) {
      const memory = memoryFiles([[initialName, text]])
      const { program } = yield* buildProgram(memory.store)
      expect(yield* Effect.result(program.retrosheetFile(gameId, fileHeader)))
        .toEqual(Result.fail(refusal))
      expect(memory.saves).toEqual([])
    }
  }),
)

it.effect("uses the injected plan only after it has checked the held file", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const held = yield* Ref.make<OpenGames>(HashMap.empty())
    const leftOut = [omitted("2@A#0", comment("injected"))]
    const status = partial(true, 1, { inning: 5, half: Half.enums.Bottom, outs: 2 })
    let calls = 0
    const plan: typeof planRetrosheetFile = () => {
      calls += 1
      return Result.succeed({
        records: [{ _tag: ExportRecordKind.enums.Comment, sources: [], text: "sentinel" }],
        name: "answer.txt", status, leftOut,
      })
    }
    const program = yield* makeGameProgram(held, undefined, undefined, undefined, plan).pipe(
      Effect.provideService(GameFiles, memory.store),
      Effect.provideService(RandomIds, fixtureIds),
    )
    expect(yield* program.retrosheetFile(gameId, fileHeader)).toEqual({
      text: 'com,"sentinel"\n', name: "answer.txt", status, leftOut,
    })
    memory.texts.set(initialName, textOf(...gameOf(extend([withHome("DET")], comment("changed"))).entries))
    expect(yield* Effect.result(program.retrosheetFile(gameId, fileHeader)))
      .toEqual(Result.fail(new SaveUnclear()))
    expect(calls).toBe(1)
    expect(memory.saves).toEqual([])
  }),
)
