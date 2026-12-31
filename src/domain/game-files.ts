import { Context, Schema, String, type Effect } from "effect"
import type { GameFileCreateError, GameFileFailed, GameFileReadError, GameFileReplaceError } from "./game-file-errors.ts"

/** A visible, single local path component with an exact `.jsonl` suffix. */
export const GameFileName = Schema.String.check(
  Schema.isPattern(/^[^./\uD800-\uDFFF][^/\uD800-\uDFFF]*\.jsonl(?![\s\S])/u),
  Schema.makeFilter((name) => !String.includes(name, "\0")),
).pipe(Schema.brand("GameFileName"))

/** The filename exactly as supplied or listed, without case folding or normalization. */
export type GameFileName = typeof GameFileName.Type

/** Whole UTF-8 text files in one store, independent of their game content. */
export interface GameFileStore {
  /** Lists all visible plain game files in code-unit order, or an empty list. */
  readonly list: Effect.Effect<ReadonlyArray<GameFileName>, GameFileFailed>
  /** Reads strict UTF-8, keeping the byte-order mark and refusing links and folders. */
  readonly read: (name: GameFileName) => Effect.Effect<string, GameFileReadError>
  /** Publishes whole text only at an unused name. An uncertain result requires a read. */
  readonly create: (name: GameFileName, text: string) => Effect.Effect<void, GameFileCreateError>
  /** Swaps in whole text only after comparing the exact prior bytes. An uncertain result requires a read. */
  readonly replace: (name: GameFileName, before: string, after: string) => Effect.Effect<void, GameFileReplaceError>
}

/** Storage capability for listing, reading and conditionally publishing whole game files. */
export class GameFiles extends Context.Service<GameFiles, GameFileStore>()("fourth-out/domain/GameFiles") {}
