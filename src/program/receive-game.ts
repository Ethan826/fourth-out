import { Array as Arr, Effect, Match } from "effect"
import type { GameId } from "../domain/game.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import { ReceiveAction, type ReceivePlan } from "../domain/saved-game.ts"
import { findSavedGame } from "../features/game-catalog.ts"
import type { decideReceive } from "../features/receive-game.ts"
import { receive } from "../features/receive.ts"
import { decodeLedger } from "../format/handoff/index.ts"
import type { GameSession } from "./game-session.ts"
import { checkPublished, publishGame } from "./publish-game.ts"

/** Validate a handoff before locking its game and the store for publication. */
export const receiveGame = Effect.fnUntraced(function* (
  session: GameSession, planReceive: typeof decideReceive, text: string,
) {
  const entries = yield* Effect.fromResult(decodeLedger(text))
  const incoming = yield* Effect.fromResult(receive(Arr.empty(), entries))
  const game = incoming.setup.game
  return yield* session.withGame(game, session.store.withPermit(
    joinSavedGame(session, planReceive, game, entries),
  ))
})

const joinSavedGame = Effect.fnUntraced(function* (
  session: GameSession, planReceive: typeof decideReceive, game: GameId,
  entries: ReadonlyArray<GameEntry>,
) {
  const held = yield* session.held(game)
  const files = yield* session.observe
  const found = yield* Effect.fromResult(findSavedGame(files, game, held))
  const plan = yield* Effect.fromResult(planReceive(found, entries))
  return yield* publishReceipt(session, plan)
})

const publishReceipt = (session: GameSession, { answer, write }: ReceivePlan) =>
  Match.valueTags(write, {
    [ReceiveAction.enums.Create]: ({ name }) =>
      publishGame(session, name, answer.game,
        (text) => session.files.create(name, text), { name, answer }),
    [ReceiveAction.enums.Replace]: ({ opened }) =>
      publishGame(session, opened.name, answer.game,
        (text) => session.files.replace(opened.name, opened.text, text),
        { name: opened.name, answer }),
    [ReceiveAction.enums.Compare]: ({ opened }) =>
      checkPublished(session, opened, { name: opened.name, answer }),
  })
