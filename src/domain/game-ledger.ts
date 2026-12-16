/**
 * The ledger of T02 with its real content (design section 5.7): a game's
 * entries are `Entry(GameSetup, GameEvent)`, and its fold's output is an
 * `EffectiveGame` of the same two types.
 */
import { Result, Schema } from "effect"
import type { EffectiveGame } from "./effective.ts"
import { GameEvent } from "./events.ts"
import { GameSetup } from "./game.ts"
import { Entry } from "./ledger.ts"
import { strictParsing } from "./strict.ts"

/** The schema of a game's ledger entry (design section 5.2). */
export const GameEntry = Entry(GameSetup, GameEvent)

/** One entry of a game's ledger. */
export type GameEntry = typeof GameEntry.Type

/** The encoded form of a ledger entry. */
export type EncodedGameEntry = typeof GameEntry.Encoded

/** A game's effective setup and events, the fold's output (section 6.1). */
export type Game = EffectiveGame<GameSetup, GameEvent>

/** The strict decoder of {@link GameEntry}. */
const decodeEntry = Schema.decodeUnknownResult(GameEntry, strictParsing)

/** The strict encoder of {@link GameEntry}. */
const encodeEntry = Schema.encodeResult(GameEntry, strictParsing)

/**
 * Decodes a ledger entry strictly (coordinator ruling F5): an unknown key
 * at any depth, in the envelope or in its content, is an error. The
 * promise covers plain data as JSON can express it, as `strictParsing`
 * states (coordinator ruling R3); an array's extra property, a
 * nonenumerable or symbol key, a getter and a class instance are outside
 * it.
 */
export const decodeGameEntry = (
  input: unknown,
): Result.Result<GameEntry, Schema.SchemaError> => decodeEntry(input)

/** Encodes a ledger entry strictly; the inverse of {@link decodeGameEntry}. */
export const encodeGameEntry = (
  entry: GameEntry,
): Result.Result<EncodedGameEntry, Schema.SchemaError> => encodeEntry(entry)
