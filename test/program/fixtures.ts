import { assert, expect } from "@effect/vitest"
import { Array as Arr, Effect, HashMap, Ref } from "effect"
import {
  GameFileChanged, GameFileExists, GameFileMissing,
} from "../../src/domain/game-file-errors.ts"
import {
  GameFiles, type GameFileName, type GameFileStore,
} from "../../src/domain/game-files.ts"
import type { SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { Team, TeamId, type GameSetup } from "../../src/domain/game.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { SavedKind, type AlreadySaved } from "../../src/domain/saved-game.ts"
import { foldLedger } from "../../src/features/fold.ts"
import type { proposeAct, ScorerAnswer } from "../../src/features/propose-act.ts"
import type { decideReceive } from "../../src/features/receive-game.ts"
import type { decideCommit } from "../../src/features/save-act.ts"
import { encodeLedger } from "../../src/format/handoff/index.ts"
import { makeGameProgram } from "../../src/program/game-program.ts"
import type { OpenGames } from "../../src/program/game-session.ts"
import { answers, proposed, thrown, written } from "../features/propose-fixtures.ts"
import { fileName } from "../runtime/fixtures.ts"
import { root } from "../support/batter-moves.ts"
import { replayOf, success } from "../support/decisions.ts"
import { fixtureGame } from "../support/ledger.ts"
import { ball, strike } from "../support/plays.ts"
import { setupOf } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

export { fixtureGame as gameId, root }
export const initialName = fileName("box.jsonl")
export const startSetup = setupOf(boxFourSetup)
export const firstIntent = thrown(PitchOutcome.enums.Ball)
export const otherIntent = thrown(PitchOutcome.enums.CalledStrike)
export const firstEntry = written("2@first", "1@A", "1@A", ball)
export const otherEntry = written("2@second", "1@A", "1@A", ball)
export const nextEntry = written("3@third", "2@first", "2@first", ball)
export const changedEntry = written("2@first", "1@A", "1@A", strike)
export const folded = (...entries: ReadonlyArray<GameEntry>) =>
  success(foldLedger(entries))
export const textOf = (...entries: Arr.NonEmptyReadonlyArray<GameEntry>) =>
  success(encodeLedger(entries))
export const initialText = textOf(root)

export const teamIds = (visiting: string, home: string): GameSetup => ({
  ...startSetup,
  teams: {
    [Team.enums.VisitingTeam]: teamId(Team.enums.VisitingTeam, visiting),
    [Team.enums.HomeTeam]: teamId(Team.enums.HomeTeam, home),
  },
})

const homeLineup = startSetup.lineups[Team.enums.HomeTeam]
const [firstBatter, , ...remainingBatters] = homeLineup.slots

export const badSetup: GameSetup = {
  ...startSetup,
  lineups: {
    ...startSetup.lineups,
    [Team.enums.HomeTeam]: {
      ...homeLineup,
      slots: [firstBatter, firstBatter, ...remainingBatters],
    },
  },
}

export const actAnswer = (entry: GameEntry, ...earlier: ReadonlyArray<GameEntry>) =>
  ({ _tag: SavedKind.enums.ActSaved, game: folded(...earlier, entry) })

export const takenProposal = (answer: ScorerAnswer | AlreadySaved | SaveUnclear) => {
  assert("replay" in answer)
  return proposed(answer).entry
}

export const expectActProposal = (
  answer: ScorerAnswer | AlreadySaved | SaveUnclear,
  entry: GameEntry, ...earlier: ReadonlyArray<GameEntry>
) => {
  expect(answer).toEqual({
    _tag: answers.Proposal, entry, moves: [], replay: replayOf([...earlier, entry]),
  })
  return takenProposal(answer)
}

export const fixtureIds = RandomIds.of({
  game: Effect.succeed(fixtureGame),
  act: Effect.succeed(firstEntry.id.device),
})

export const buildProgram = Effect.fnUntraced(function* (
  files: GameFileStore, ids = fixtureIds,
  initial: OpenGames = HashMap.empty(), propose?: typeof proposeAct,
  planCommit?: typeof decideCommit, planReceive?: typeof decideReceive,
) {
  const held = yield* Ref.make(initial)
  const program = yield* makeGameProgram(held, propose, planCommit, planReceive).pipe(
    Effect.provideService(GameFiles, files),
    Effect.provideService(RandomIds, ids),
  )
  return { program, held }
})

type Files = ReadonlyArray<readonly [GameFileName, string]>

export const memoryFiles = (initial: Files = [[initialName, initialText]]) => {
  const texts = new Map(initial)
  const reads: Array<GameFileName> = []
  const saves: Array<{
    readonly name: GameFileName
    readonly before: string | undefined
    readonly after: string
  }> = []
  const store: GameFileStore = {
    list: Effect.sync(() => Array.from(texts.keys())),
    read: (name) => Effect.suspend(() => {
      reads.push(name)
      const text = texts.get(name)
      return text === undefined
        ? Effect.fail(new GameFileMissing({ name })) : Effect.succeed(text)
    }),
    create: (name, text) => Effect.suspend(() => {
      saves.push({ name, before: undefined, after: text })
      if (texts.has(name)) return Effect.fail(new GameFileExists({ name }))
      texts.set(name, text)
      return Effect.void
    }),
    replace: (name, before, after) => Effect.suspend(() => {
      saves.push({ name, before, after })
      if (texts.get(name) !== before) {
        return Effect.fail(new GameFileChanged({ name }))
      }
      texts.set(name, after)
      return Effect.void
    }),
  }
  return { texts, reads, saves, store }
}

const teamId = (side: keyof GameSetup["teams"], value: string) =>
  ({ ...startSetup.teams[side], id: TeamId.make(value) })
