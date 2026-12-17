import { Schema } from "effect"
import type { CallReason } from "./game.ts"

/** The ways a game ends under OBR rules 7.01 and 7.02. */
export const GameEndReason = Schema.Enum({
  Regulation: "regulation",
  WalkOff: "walkOff",
  Called: "called",
})

/** A game's ending reason (design section 8.5). */
export type GameEndReason = typeof GameEndReason.Type

/** The tags of the derived game status (design section 8.1). */
export const GameStatusTag = Schema.Enum({
  InProgress: "inProgress",
  GameEnded: "gameEnded",
})

/** An open game or its recorded ending (design section 8.5). */
export type GameStatus =
  | { readonly _tag: typeof GameStatusTag.enums.InProgress }
  | {
      readonly _tag: typeof GameStatusTag.enums.GameEnded
      /** Whether the game ended at the close of a half or on a walk-off. */
      readonly reason: Exclude<GameEndReason, typeof GameEndReason.enums.Called>
    }
  | {
      readonly _tag: typeof GameStatusTag.enums.GameEnded
      /** The ending classification for a called game. */
      readonly reason: typeof GameEndReason.enums.Called
      /** The scorer's reason for the early call. */
      readonly callReason: CallReason
    }
