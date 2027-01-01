import { Effect, HashMap, Layer, Option, Ref } from "effect"
import { FolderLock } from "../domain/folder-lock.ts"
import type { TextFiles } from "../domain/text-files.ts"
import { diskGameFilesLayer } from "../runtime/disk-game-files.ts"
import { diskTextFilesLayer, homeFolder } from "../runtime/disk-text-files.ts"
import { folderLockLayer } from "../runtime/folder-lock.ts"
import { randomIdsLayer } from "../runtime/identifiers.ts"
import { makeGameProgram, type GameProgram } from "./game-program.ts"
import type { OpenGames } from "./game-session.ts"

/** Read the host's home directory for callers that need a default path. */
export const gamesHomeFolder = homeFolder

/** Run with a locked disk store, releasing it on every exit from use. */
export const withGames = <A, E, R>(
  folder: string, use: (program: GameProgram) => Effect.Effect<A, E, R>,
) => Effect.gen(function* () {
  const lock = yield* FolderLock
  const open = yield* Ref.make<OpenGames>(HashMap.empty())
  const program = yield* makeGameProgram(open)
  return yield* provideTextFiles(lock.folder, use(program))
}).pipe(Effect.provide(
  Layer.merge(diskGameFilesLayer, randomIdsLayer()).pipe(
    Layer.provideMerge(folderLockLayer(folder)),
  ),
))

const provideTextFiles = <A, E, R>(
  folder: string, use: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, Exclude<R, TextFiles>> =>
  Effect.provide(use, diskTextFilesLayer(Option.some(folder)))
