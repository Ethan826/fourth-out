import { Effect, Option, Result, type Ref } from "effect"
import { GameFiles } from "../domain/game-files.ts"
import type { GameId, GameSetup } from "../domain/game.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import type { DeviceId } from "../domain/ledger.ts"
import { RandomIds, type RandomIdSource } from "../domain/random-ids.ts"
import type { OpenGame } from "../domain/saved-game.ts"
import type { ScorerIntent } from "../domain/scorer-intent.ts"
import {
  findSavedGame, listSavedGames, openSavedGame,
} from "../features/game-catalog.ts"
import { proposeAct } from "../features/propose-act.ts"
import { actSaved, decideCommit, savedProposal } from "../features/save-act.ts"
import { decideNewGame, gameStarted } from "../features/save-game.ts"
import {
  gameSession, type GameSession, type OpenGames,
} from "./game-session.ts"
import { checkPublished, publishGame } from "./publish-game.ts"

/**
 * Build one Program for the store over a caller-owned open-game Ref.
 * All views of the store share this value and its interruption-safe locks.
 * The pure decisions can be supplied by a caller, including a proposer
 * that reuses results for identical inputs.
 */
export const makeGameProgram = Effect.fnUntraced(function* (
  openGames: Ref.Ref<OpenGames>, propose: typeof proposeAct = proposeAct,
  planCommit: typeof decideCommit = decideCommit,
) {
  const ids = yield* RandomIds
  const session = yield* gameSession(yield* GameFiles, openGames)
  return {
    /** Allocate an ID for a future start, without creating a file. */
    newGameId: ids.game,
    /** Report each file in store order, with no rows for an empty store. */
    listGames: Effect.map(session.observe, listSavedGames),
    /** Return the held game or read and fold the unique matching file. */
    openGame: (game: GameId) =>
      session.withGame(game, Effect.tap(readGame(session, game),
        session.remember).pipe(Effect.map((opened) => opened.game))),
    /** Create the named game's setup or confirm the game already on disk. */
    startGame: (game: GameId, setup: GameSetup) =>
      session.withGame(game,
        session.store.withPermit(start(session, ids, game, setup))),
    /** Propose an intent. Earlier IDs are empty on the tap's first call. */
    proposeAct: (
      game: GameId, intent: ScorerIntent, earlier: ReadonlyArray<DeviceId>,
    ) => session.withGame(game,
      proposeForGame(session, ids, propose, game, intent, earlier)),
    /** Confirm or publish the exact proposed entry for this game and intent. */
    commitAct: (game: GameId, intent: ScorerIntent, entry: GameEntry) =>
      session.withGame(game,
        commit(session, propose, planCommit, game, intent, entry)),
  }
})

const readGame = Effect.fnUntraced(function* (
  session: GameSession, game: GameId,
) {
  const held = yield* session.held(game)
  return yield* Option.match(held, {
    onSome: Effect.succeed,
    onNone: () => session.store.withPermit(openFromFiles(session, game)),
  })
})

const openFromFiles = Effect.fnUntraced(function* (
  session: GameSession, game: GameId,
) {
  const files = yield* session.observe
  return yield* Effect.fromResult(openSavedGame(files, game))
})

const proposeForGame = Effect.fnUntraced(function* (
  session: GameSession, ids: RandomIdSource, propose: typeof proposeAct,
  game: GameId, intent: ScorerIntent, earlier: ReadonlyArray<DeviceId>,
) {
  const opened = yield* readGame(session, game)
  const saved = savedProposal(opened.game, earlier)
  if (Option.isSome(saved)) {
    return yield* checkPublished(session, opened, saved.value)
  }
  const identifier = yield* ids.act
  const answer = propose(opened.game.entries, identifier, intent)
  yield* session.remember(opened)
  return answer
})

const commit = Effect.fnUntraced(function* (
  session: GameSession, propose: typeof proposeAct,
  planCommit: typeof decideCommit,
  game: GameId, intent: ScorerIntent, entry: GameEntry,
) {
  const opened = yield* readGame(session, game)
  yield* session.remember(opened)
  const plan = planCommit(opened.game, intent, entry, propose)
  if (Result.isFailure(plan)) return plan.failure
  return yield* Option.match(plan.success, {
    onNone: () => checkPublished(session, opened, actSaved(opened.game)),
    onSome: (next) => replace(session, opened, next),
  })
})

const replace = (
  session: GameSession, opened: OpenGame, next: OpenGame["game"],
) =>
  publishGame(session, opened.name, next,
    (text) => session.files.replace(opened.name, opened.text, text),
    actSaved(next))

const start = Effect.fnUntraced(function* (
  session: GameSession, ids: RandomIdSource, game: GameId, setup: GameSetup,
) {
  const held = yield* session.held(game)
  const files = yield* session.observe
  const found = findSavedGame(files, game, held)
  if (Result.isFailure(found)) return found.failure
  return yield* Option.match(found.success, {
    onNone: () => create(session, ids, game, setup),
    onSome: (opened) => checkStarted(session, opened),
  })
})

const checkStarted = (session: GameSession, opened: OpenGame) =>
  checkPublished(session, opened, gameStarted(opened.game))

const create = Effect.fnUntraced(function* (
  session: GameSession, ids: RandomIdSource, game: GameId, setup: GameSetup,
) {
  const identifier = yield* ids.act
  const decided = decideNewGame(game, setup, identifier)
  if (Result.isFailure(decided)) return decided.failure
  const { name, game: next } = decided.success
  return yield* publishGame(session, name, next,
    (text) => session.files.create(name, text), gameStarted(next))
})
