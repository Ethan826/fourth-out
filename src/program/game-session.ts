import { Effect, HashMap, Option, Ref, Result, Semaphore } from "effect"
import type { GameFileName, GameFileStore } from "../domain/game-files.ts"
import type { GameId } from "../domain/game.ts"
import type { OpenGame } from "../domain/saved-game.ts"
import { decodeLedger } from "../format/handoff/index.ts"

/** The held games by ID, empty before opening any game or after restart. */
export type OpenGames = HashMap.HashMap<GameId, OpenGame>

/** File and cache effects for a store, with independent per-game permits. */
export const gameSession = Effect.fnUntraced(function* (
  files: GameFileStore, openGames: Ref.Ref<OpenGames>,
) {
  const games = yield* Ref.make(HashMap.empty<GameId, Semaphore.Semaphore>())
  const store = yield* Semaphore.make(1)
  return {
    /** Whole-file storage with exact comparisons for replacement. */
    files,
    /** The shared permit for starting and opening games. */
    store,
    /** Read the cached image, or none when the game is closed. */
    held: (game: GameId) => Effect.map(Ref.get(openGames), HashMap.get(game)),
    /** Store the read or published image by its setup's game identifier. */
    remember: (opened: OpenGame) =>
      Ref.update(openGames, HashMap.set(opened.game.setup.game, opened)),
    /** Discard the held image, if any, so the next request rereads it. */
    close: (game: GameId) => Ref.update(openGames, HashMap.remove(game)),
    /** Read files in list order. The observation is empty for an empty list. */
    observe: Effect.flatMap(files.list, (names) =>
      Effect.forEach(names, readFile(files))),
    /** Acquire a game's permit for the effect, releasing it on interruption. */
    withGame: <A, E>(game: GameId, effect: Effect.Effect<A, E>) =>
      Effect.flatMap(permitFor(games, game),
        (permit) => permit.withPermit(effect)),
  }
})

/** A store's effects and its locks, shared by all callers of that Program. */
export type GameSession = Effect.Success<ReturnType<typeof gameSession>>

const permitFor = (
  games: Ref.Ref<HashMap.HashMap<GameId, Semaphore.Semaphore>>,
  game: GameId,
) => Ref.modify(games, (current) => Option.match(HashMap.get(current, game), {
  onSome: (permit) => [permit, current],
  onNone: () => addPermit(current, game),
}))

const addPermit = (
  current: HashMap.HashMap<GameId, Semaphore.Semaphore>, game: GameId,
): readonly [Semaphore.Semaphore, typeof current] => {
  const permit = Semaphore.makeUnsafe(1)
  return [permit, HashMap.set(current, game, permit)]
}

const readFile = (files: GameFileStore) =>
  (name: GameFileName) => Effect.map(Effect.result(files.read(name)),
    (read) => ({ name, contents: Result.flatMap(read, decodeFile) }))

const decodeFile = (text: string) =>
  Result.map(decodeLedger(text), (entries) => ({ text, entries }))
