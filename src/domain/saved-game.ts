import { Schema, type Array as Arr, type Result } from "effect"
import type { GameFileReadError } from "./game-file-errors.ts"
import type { GameFileName } from "./game-files.ts"
import type { Game, GameEntry } from "./game-ledger.ts"

/** An open ledger and the file image used for its next comparison. */
export interface OpenGame {
  /** The exact listed or created filename within the store. */
  readonly name: GameFileName
  /** The exact text last read or published, including its line endings. */
  readonly text: string
  /** The ledger folded from that text, even if replay refuses its setup. */
  readonly game: Game
}

/** A file observation before folding or checking for duplicate games. */
export interface ObservedGameFile<DecodeRefusal> {
  /** The exact filename returned by the store. */
  readonly name: GameFileName
  /** The read and decode result, with the original text on success. */
  readonly contents: Result.Result<DecodedGameFile,
    GameFileReadError | DecodeRefusal>
}

/** A readable handoff file, possibly with a ledger that cannot fold. */
export interface DecodedGameFile {
  /** The exact text used for decoding and later file comparisons. */
  readonly text: string
  /** The decoded nonempty entry list in file order. */
  readonly entries: Arr.NonEmptyReadonlyArray<GameEntry>
}

/** A listed file that could not be read or decoded. */
export interface UnreadableGameFile<Refusal> {
  /** The filename that might hold the requested game. */
  readonly name: GameFileName
  /** The exact read or decode refusal for that file. */
  readonly refusal: Refusal
}

/** A listing row in store order, including a game or its opening refusal. */
export interface ListedGameFile<Refusal> {
  /** The exact filename from the store. */
  readonly name: GameFileName
  /** The folded game on success or the reason this file cannot open. */
  readonly result: Result.Result<Game, Refusal>
}

/** Answers confirming that a game or one of its entries is on disk. */
export const SavedKind = Schema.Enum({
  AlreadySaved: "AlreadySaved",
  ActSaved: "ActSaved",
  GameStarted: "GameStarted",
  GameReceived: "GameReceived",
})

/** A previous proposal of the tap is already in the file. */
export interface AlreadySaved {
  readonly _tag: typeof SavedKind.enums.AlreadySaved
  /** The saved entry whose device identifier was supplied by the caller. */
  readonly entry: GameEntry
}

/** The requested entry is in the file. */
export interface ActSaved {
  readonly _tag: typeof SavedKind.enums.ActSaved
  /** The current folded game, which may include newer entries. */
  readonly game: Game
}

/** The game exists in the store, including any acts already recorded. */
export interface GameStarted {
  readonly _tag: typeof SavedKind.enums.GameStarted
  /** The current folded game and its setup as saved in the file. */
  readonly game: Game
}

/** The received ledger has been joined with the game in the store. */
export interface GameReceived {
  readonly _tag: typeof SavedKind.enums.GameReceived
  /** The current folded game, including all entries from both copies. */
  readonly game: Game
  /** The count of new folded entries, zero for the same or an older copy. */
  readonly added: number
}

/** The file operation needed to complete a receipt. */
export const ReceiveAction = Schema.Enum({
  Create: "Create",
  Replace: "Replace",
  Compare: "Compare",
})

/** A successful join and the operation needed to confirm it on disk. */
export interface ReceivePlan {
  /** The answer to give after the file operation succeeds. */
  readonly answer: GameReceived
  /** The file operation, with the name or exact file image it needs. */
  readonly write:
    | {
      readonly _tag: typeof ReceiveAction.enums.Create
      /** The name to create from the setup in force. */
      readonly name: GameFileName
    }
    | {
      readonly _tag: typeof ReceiveAction.enums.Replace
      /** The file image to compare before replacing it. */
      readonly opened: OpenGame
    }
    | {
      readonly _tag: typeof ReceiveAction.enums.Compare
      /** The file image to check before confirming receipt. */
      readonly opened: OpenGame
    }
}
