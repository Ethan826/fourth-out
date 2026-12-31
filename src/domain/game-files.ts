import { Context, Schema, String, type Effect } from "effect"
import type {
  GameFileCreateError, GameFileFailed, GameFileReadError, GameFileReplaceError,
} from "./game-file-errors.ts"

/** A visible, single local path component with an exact `.jsonl` suffix. */
export const GameFileName = Schema.String.check(
  Schema.isPattern(/^[^./\uD800-\uDFFF][^/\uD800-\uDFFF]*\.jsonl(?![\s\S])/u),
  Schema.makeFilter((name) => !String.includes(name, "\0")),
).pipe(Schema.brand("GameFileName"))

/** The supplied or listed filename, preserving its case and spelling. */
export type GameFileName = typeof GameFileName.Type

/** Whole UTF-8 text files in one store, independent of their game content. */
export interface GameFileStore {
  /** Lists visible plain game files in code-unit order, empty if none. */
  readonly list: Effect.Effect<ReadonlyArray<GameFileName>, GameFileFailed>
  /** Reads plain files as strict UTF-8 while keeping the byte-order mark. */
  readonly read: (name: GameFileName) =>
    Effect.Effect<string, GameFileReadError>
  /** Publishes whole text at an unused name. Read again on uncertainty. */
  readonly create: (name: GameFileName, text: string) =>
    Effect.Effect<void, GameFileCreateError>
  /** Replaces whole text after an exact byte check. Read on uncertainty. */
  readonly replace: (name: GameFileName, before: string, after: string) =>
    Effect.Effect<void, GameFileReplaceError>
}

/** Lists, reads and conditionally publishes whole game files. */
export class GameFiles extends Context.Service<GameFiles, GameFileStore>()(
  "fourth-out/domain/GameFiles",
) {}
