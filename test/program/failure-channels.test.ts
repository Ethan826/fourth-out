import { expect, it } from "@effect/vitest"
import { Effect, Result } from "effect"
import { NothingToUndo } from "../../src/domain/decisions.ts"
import { GameFileFailed, GameFileOperation } from "../../src/domain/game-file-errors.ts"
import { GameDoesNotFold, IdentifierTaken, ProposalDiffers } from "../../src/domain/game-store-refusals.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { SetupMissing } from "../../src/features/fold.ts"
import { umpire } from "../features/pitch-act-fixtures.ts"
import { answers, intents } from "../features/propose-fixtures.ts"
import { historyOf } from "../support/batter-moves.ts"
import { strike } from "../support/plays.ts"
import {
  buildProgram, changedEntry, firstEntry, firstIntent, gameId, initialName,
  memoryFiles, root, startSetup, textOf,
} from "./fixtures.ts"
import { firstText } from "./receive-fixtures.ts"

const undo = { _tag: intents.Undo }
const refusal = { _tag: answers.Refusal, refusal: new NothingToUndo() }

it.effect("passes through a store listing failure for every call that needs to open a game", () =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const error = new GameFileFailed({ operation: GameFileOperation.enums.List, detail: "unavailable" })
    const { program } = yield* buildProgram({ ...memory.store, list: Effect.fail(error) })
    const expected = Result.fail(error)
    expect(yield* Effect.result(program.startGame(gameId, startSetup))).toEqual(expected)
    expect(yield* Effect.result(program.proposeAct(gameId, firstIntent, []))).toEqual(expected)
    expect(yield* Effect.result(program.commitAct(gameId, firstIntent, firstEntry))).toEqual(expected)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(expected)
    expect(memory.reads).toEqual([])
    expect(memory.saves).toEqual([])
  }),
)

it.effect("fails whole commits for identifiers taken, differing proposals and decision fold errors", () =>
  Effect.gen(function* () {
    const saved = memoryFiles([[initialName, firstText]])
    const existing = yield* buildProgram(saved.store)
    expect(yield* Effect.result(existing.program.commitAct(gameId, firstIntent, changedEntry)))
      .toEqual(Result.fail(new IdentifierTaken({ entry: firstEntry })))
    const original = memoryFiles()
    const originalGame = yield* buildProgram(original.store)
    expect(yield* Effect.result(originalGame.program.commitAct(gameId, undo, firstEntry)))
      .toEqual(Result.fail(new ProposalDiffers({ answer: refusal })))
    const foldRefusal = new GameDoesNotFold({ refusals: [new SetupMissing()] })
    const injected = yield* buildProgram(original.store, undefined, undefined, undefined, () => Result.fail(foldRefusal))
    expect(yield* Effect.result(injected.program.commitAct(gameId, firstIntent, firstEntry)))
      .toEqual(Result.fail(foldRefusal))
    expect([saved.saves, original.saves]).toEqual([[], []])
  }),
)

it.effect("succeeds with whole baseball questions and refusals", () =>
  Effect.gen(function* () {
    const [, ...strikes] = historyOf(strike, strike, strike)
    const pending = memoryFiles([[initialName, textOf(root, ...strikes)]])
    const questioned = yield* buildProgram(pending.store)
    expect(yield* Effect.result(questioned.program.proposeAct(gameId, firstIntent, []))).toEqual(Result.succeed({
      _tag: answers.Question,
      question: { _tag: PitchActKind.enums.UmpireCount, offered: umpire(0, 2) },
    }))
    const original = yield* buildProgram(memoryFiles().store)
    expect(yield* Effect.result(original.program.proposeAct(gameId, undo, []))).toEqual(Result.succeed(refusal))
  }),
)
