import { Equal, Option, Record as Rec } from "effect"
import type { GameState } from "./state.ts"

/** Compare the seven scoring facts used to decide if a play changes play. */
export const sameSituation = (left: GameState, right: GameState): boolean =>
  Equal.equals(left.status, right.status) &&
  left.inning === right.inning &&
  left.half === right.half &&
  left.outs === right.outs &&
  Equal.equals(left.score, right.score) &&
  Equal.equals(left.due, right.due) &&
  Equal.equals(playersOn(left), playersOn(right))

const playersOn = ({ bases }: GameState) =>
  Rec.map(bases, Option.map(({ player }) => player))
