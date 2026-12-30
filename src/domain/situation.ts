import { Equal, Option, Record as Rec } from "effect"
import type { GameState } from "./state.ts"

/**
 * Whether both states have the same inning and batting side. “Backing
 * out” uses this to locate the last pitch and bound older replacements.
 */
export const sameHalf = (left: GameState, right: GameState): boolean =>
  left.inning === right.inning && left.half === right.half

/** Compare the seven scoring facts used to decide if a play changes play. */
export const sameSituation = (left: GameState, right: GameState): boolean =>
  Equal.equals(left.status, right.status) &&
  sameHalf(left, right) &&
  left.outs === right.outs &&
  Equal.equals(left.score, right.score) &&
  Equal.equals(left.due, right.due) &&
  Equal.equals(playersOn(left), playersOn(right))

const playersOn = ({ bases }: GameState) =>
  Rec.map(bases, Option.map(({ player }) => player))
