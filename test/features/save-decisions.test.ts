import { expect, it } from "@effect/vitest"
import { Array as Arr, Option, Result } from "effect"
import { GameFileMissing } from "../../src/domain/game-file-errors.ts"
import { GameFileName } from "../../src/domain/game-files.ts"
import {
  IdentifierTaken, ProposalDiffers, SaveUnclear, ViewOutOfDate,
} from "../../src/domain/game-store-refusals.ts"
import { NothingToUndo } from "../../src/domain/decisions.ts"
import { GameId, Team, TeamId, type GameSetup } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { decideCommit, savedProposal } from "../../src/features/save-act.ts"
import { confirmSaved, gameFileName } from "../../src/features/save-game.ts"
import { historyOf, root } from "../support/batter-moves.ts"
import { B, replayOf, success } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import { ball, strike } from "../support/plays.ts"
import { setupOf } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"
import { umpire } from "./pitch-act-fixtures.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { answers, intents, thrown, written } from "./propose-fixtures.ts"

const tap = thrown(PitchOutcome.enums.Ball)
const otherTap = thrown(PitchOutcome.enums.CalledStrike)
const entry = written("2@B", "1@A", "1@A", ball)
const next = written("3@C", "2@B", "2@B", strike)
const original = success(foldLedger([root]))
const progressed = success(foldLedger([root, entry, next]))

it("selects an older proposal among all identifiers or asks for a new one", () => {
  const latest = ref("2@unused").device
  expect(savedProposal(progressed, [B, latest])).toEqual(
    Option.some({ _tag: SavedKind.enums.AlreadySaved, entry }),
  )
  expect(savedProposal(original, [B, latest])).toEqual(Option.none())
})

it("orders presence, identifier conflict and an old parent before reconsideration", () => {
  const undo = { _tag: intents.Undo }
  const absent = { _tag: intents.Retract, named: ref("9@absent") }
  expect(decideCommit(progressed, undo, entry)).toEqual(Result.succeed(Option.none()))
  expect(decideCommit(progressed, absent, { ...entry, act: next.act }))
    .toEqual(Result.fail(new IdentifierTaken({ entry })))
  expect(decideCommit(progressed, absent, { ...entry, id: ref("2@unused") }))
    .toEqual(Result.fail(new ViewOutOfDate({ game: progressed })))
})

it("returns the complete new proposal for another intent or an invalid parent count", () => {
  const other = written("2@B", "1@A", "1@A", strike)
  const differs = (replacement: typeof entry) => Result.fail(new ProposalDiffers({
    answer: {
      _tag: answers.Proposal, entry: replacement, moves: [],
      replay: replayOf([root, replacement]),
    },
  }))
  expect(decideCommit(original, otherTap, entry)).toEqual(differs(other))
  expect(decideCommit(original, tap, { ...entry, parents: Arr.empty() }))
    .toEqual(differs(entry))
  expect(decideCommit(original, tap, { ...entry, parents: [root.id, entry.id] }))
    .toEqual(differs(entry))
  expect(decideCommit(original, tap, entry))
    .toEqual(Result.succeed(Option.some(success(foldLedger([root, entry])))))
})

it("returns the whole question or refusal when the intent cannot make the entry", () => {
  const pending = success(foldLedger(historyOf(strike, strike, strike)))
  const questioned = written("5@B", "4@A", "4@A", ball)
  expect(decideCommit(pending, tap, questioned)).toEqual(Result.fail(new ProposalDiffers({
    answer: {
      _tag: answers.Question,
      question: { _tag: PitchActKind.enums.UmpireCount, offered: umpire(0, 2) },
    },
  })))
  expect(decideCommit(original, { _tag: intents.Undo }, entry))
    .toEqual(Result.fail(new ProposalDiffers({
      answer: { _tag: answers.Refusal, refusal: new NothingToUndo() },
    })))
})

it("confirms only the exact readable file image", () => {
  const name = GameFileName.make("game.jsonl")
  const held = { name, text: "exact\n", game: original }
  expect(confirmSaved(held, Result.succeed("exact\n"), entry)).toEqual(Result.succeed(entry))
  expect(confirmSaved(held, Result.succeed("exact\r\n"), entry)).toEqual(Result.fail(new SaveUnclear()))
  expect(confirmSaved(held, Result.fail(new GameFileMissing({ name })), entry))
    .toEqual(Result.fail(new SaveUnclear()))
})

it("filters ASCII before case conversion and omits empty filename parts", () => {
  const setup = setupOf(boxFourSetup)
  const teams = (visiting: string, home: string): GameSetup => ({
    ...setup,
    teams: {
      [Team.enums.VisitingTeam]: {
        ...setup.teams[Team.enums.VisitingTeam], id: TeamId.make(visiting),
      },
      [Team.enums.HomeTeam]: {
        ...setup.teams[Team.enums.HomeTeam], id: TeamId.make(home),
      },
    },
  })
  expect(gameFileName(GameId.make("/3F9 Ka0C2éE9"), teams("DÉ ET /K", "BÁa L/")))
    .toBe("det-bal-3f9a0c2e.jsonl")
  expect(gameFileName(GameId.make("AB"), teams("/é K", "BAL"))).toBe("bal-ab.jsonl")
  expect(gameFileName(GameId.make("AB"), teams("DET", "/é K"))).toBe("det-ab.jsonl")
  expect(gameFileName(GameId.make("AB"), teams("/é K", "é"))).toBe("ab.jsonl")
  expect(gameFileName(GameId.make("K"), teams("/é K", "é"))).toBe("game.jsonl")
})
