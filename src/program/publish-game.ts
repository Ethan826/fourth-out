import { Effect, Result } from "effect"
import type {
  GameFileCreateError, GameFileReplaceError,
} from "../domain/game-file-errors.ts"
import type { GameFileName } from "../domain/game-files.ts"
import type { GameId } from "../domain/game.ts"
import type { Game } from "../domain/game-ledger.ts"
import type { OpenGame } from "../domain/saved-game.ts"
import { confirmSaved, notSaved, saveRefusal } from "../features/save-game.ts"
import { encodeLedger } from "../format/handoff/index.ts"
import type { GameSession } from "./game-session.ts"

/**
 * Confirm an answer from an unchanged file, or close the held game if
 * its exact text can no longer be read.
 */
export const checkPublished = Effect.fnUntraced(function* <Answer>(
  session: GameSession, opened: OpenGame, answer: Answer,
) {
  const read = yield* Effect.result(session.files.read(opened.name))
  const checked = confirmSaved(opened, read, answer)
  if (Result.isFailure(checked)) {
    yield* session.close(opened.game.setup.game)
    return yield* Effect.fail(checked.failure)
  }
  yield* session.remember(opened)
  return checked.success
})

/** Encode and publish the next ledger, updating the held image on success. */
export const publishGame = Effect.fnUntraced(function* <Answer>(
  session: GameSession, name: GameFileName, game: Game,
  write: (text: string) => Effect.Effect<
    void, GameFileCreateError | GameFileReplaceError
  >,
  answer: Answer,
) {
  const encoded = encodeLedger(game.entries)
  if (Result.isFailure(encoded)) {
    return yield* Effect.fail(notSaved(encoded.failure))
  }
  const opened = { name, game, text: encoded.success }
  return yield* Effect.onInterrupt(
    publish(session, opened, write(opened.text), answer),
    () => session.close(game.setup.game),
  )
})

const publish = Effect.fnUntraced(function* <Answer>(
  session: GameSession, opened: OpenGame,
  write: Effect.Effect<void, GameFileCreateError | GameFileReplaceError>,
  answer: Answer,
) {
  const saved = yield* Effect.result(write)
  if (Result.isFailure(saved)) {
    return yield* finishFailure(session, opened.game.setup.game, saved.failure)
  }
  yield* session.remember(opened)
  return answer
})

const finishFailure = Effect.fnUntraced(function* (
  session: GameSession, game: GameId,
  error: GameFileCreateError | GameFileReplaceError,
) {
  const refusal = saveRefusal(error)
  if (Result.isSuccess(refusal)) return yield* Effect.fail(refusal.success)
  yield* session.close(game)
  return yield* Effect.fail(refusal.failure)
})
