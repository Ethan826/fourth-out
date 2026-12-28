import { expect } from "@effect/vitest"
import { Predicate, Result } from "effect"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { decideRetract, decideUndo } from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { replay } from "../../src/features/replay.ts"
import { modelGame, sameId } from "./decision-model.ts"
import { A, opened, success } from "./decisions.ts"
import { exportGames } from "./export-games.ts"
import { commandFrom, runCommand } from "./generated-decisions.ts"
import { ref } from "./ledger.ts"
import { comment } from "./plays.ts"
import { refusedLineup } from "./scorecard-setups.ts"
import { setupOf, typed } from "./step.ts"
import { boxFourSetup } from "./worked/setup.ts"

/** Keep every act the generated command sequence successfully writes. */
const acceptedGames = (script: ReadonlyArray<number>) => {
  let game = success(foldLedger([opened().entry]))
  const games = [game]
  for (const draw of script) {
    const model = success(modelGame(game.entries))
    const attempt = runCommand(game.entries, commandFrom(draw, model))
    if (Result.isFailure(attempt)) continue
    game = success(foldLedger([...game.entries, attempt.success.entry]))
    games.push(game)
  }
  return games
}

const strikeoutDraw = 32 + (7 << 14)
const noteCorrectionDraw = (1 << 20) + 64 + 4
const retainedEdits = [strikeoutDraw, strikeoutDraw, noteCorrectionDraw]

const editedExport = (game: Game, draw: number): ReadonlyArray<Game> => {
  const records = game.entries.filter(({ id, act }) =>
    Predicate.isTagged(act, EntryKind.enums.Record) &&
    game.events.some(({ ref: event }) => sameId(id, event.entry)))
  const target = records[draw % records.length]
  if (!target) return []
  const { entry } = success(draw % 2 === 0
    ? decideRetract(game.entries, A, target.id)
    : decideUndo(game.entries, target.id.device))
  return [success(foldLedger([...game.entries, entry]))]
}

/** Cover live games and applied acts whose resulting histories replay only in part. */
export const scorecardGames = (seed: number, script: ReadonlyArray<number>): ReadonlyArray<Game> => {
  const exports = exportGames(seed, script)
  const generated = acceptedGames([...retainedEdits, ...script])
  const shortened = exports.flatMap((game, index) =>
    editedExport(game, seed + index))
  return [...exports, ...shortened, ...generated]
}

/** Add a setup correction through the fold, as in an imported ledger. */
export const gameWithRefusedSetup = (game: Game): Game =>
  success(foldLedger([...game.entries, {
    id: ref(`${String(game.head.counter + 1)}@A`),
    parents: [game.head],
    act: {
      _tag: EntryKind.enums.Correct, target: game.setup.version,
      replacement: { _tag: EntryKind.enums.Setup, setup: setupOf(refusedLineup(boxFourSetup)) },
    },
  }]))

/** Confirm the sample exercises all four distinct history conditions. */
export const expectScorecardCoverage = (games: ReadonlyArray<Game>) => {
  const played = games.map(replay).filter((each) =>
    Predicate.isTagged(each, ReplayResult.enums.Replayed))
  expect(played.some(({ rows }) => rows.length > 0 &&
    rows.every(Predicate.isTagged(ReplayOutcome.enums.Applied)))).toBe(true)
  expect(played.some(({ rows }) => rows.some(Predicate.isTagged(ReplayOutcome.enums.Refused)))).toBe(true)
  expect(games.some(({ events, setup }) => !sameId(setup.entry, setup.version) ||
    events.some(({ ref: each }) => !sameId(each.entry, each.version)))).toBe(true)
  expect(games.some(({ entries, events }) => entries.some(({ act }) =>
    Predicate.isTagged(act, EntryKind.enums.Retract) &&
    !events.some(({ ref: each }) => sameId(each.entry, act.target))))).toBe(true)
}

/** Give each event its own record, then insert a comment at the chosen boundary. */
export const withInsertedComment = (game: Game, draw: number) => {
  const root: GameEntry = { ...opened().entry, act: {
    _tag: EntryKind.enums.Setup, game: game.setup.game, setup: game.setup.setup,
  } }
  const records = game.events.map(({ event }, index): GameEntry => {
    const anchor = ref(`${String(index + 1)}@A`)
    return {
      id: ref(`${String(index + 2)}@A`), parents: [anchor],
      act: { _tag: EntryKind.enums.Record, anchor, events: [event] },
    }
  })
  const before = success(foldLedger([root, ...records]))
  const position = draw % (records.length + 1)
  const anchor = ref(`${String(position + 1)}@A`)
  const id = ref(`${String(before.head.counter + 1)}@A`)
  const after = success(foldLedger([...before.entries, {
    id, parents: [before.head],
    act: { _tag: EntryKind.enums.Record, anchor, events: [typed(comment("inserted"))] },
  }]))
  return { before, after, position, inserted: { entry: id, version: id, item: 0 } }
}
