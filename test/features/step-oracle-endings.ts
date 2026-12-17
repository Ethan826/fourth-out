import { Option } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import type { CallReason } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import type { Reading } from "./step-oracle-outs.ts"
import { previousBatter, type Orders, type Plain } from "./step-oracle-state.ts"

/** An early call in the plain scorer (OBR rules 7.01(d) and 7.02(a)). */
export const calledGame = (
  state: Plain, reason: CallReason,
): Plain | undefined => {
  if (state.ended !== "") return undefined
  const [away, home] = state.score
  const [awayAtStart, homeAtStart] = state.inningStart
  const official = state.inning > 5 ||
    (state.inning === 5 && !state.top &&
      (home > away || (home === away && home > homeAtStart)))
  if (!official || home === away) return undefined
  if (away > home && awayAtStart <= homeAtStart) return undefined
  return { ...state, status: {
    _tag: GameStatusTag.enums.GameEnded,
    reason: GameEndReason.enums.Called, callReason: reason,
  } }
}

/** The plain scorer's alternative placed runner (OBR rule 7.01(b)(2)(B)). */
export const choseRunner = (
  state: Plain, orders: Orders, pitcher: string | undefined, player: string,
): Plain | undefined => {
  if (state.inning < 10 || state.actionTaken || pitcher === undefined) {
    return undefined
  }
  const eligible = previousBatter(state, orders, 2)
  if (state.bases[1] !== pitcher || player !== eligible) {
    return undefined
  }
  return { ...state, bases: [undefined, player, undefined] }
}

const origins = [RunnerOrigin.enums.Batter, ...Object.values(Base.enums)]

/** Limit the runs encoded by a play in the winning half (OBR 7.01(e)). */
export const winningCrossings = (
  state: Plain, reading: Reading,
  stated: ReadonlyArray<RunnerOutcome | undefined>, outOfPark: boolean,
): Reading => {
  if (state.top || state.inning < 9) return reading
  if (outOfPark && reading.codes[RunnerOrigin.enums.Batter] === "H") {
    return reading
  }
  const needed = state.score[0] - state.score[1] + 1
  const at = (index: number) => {
    const outcome = stated[index]
    return outcome && "order" in outcome
      ? Option.getOrElse(outcome.order, () => 4 - index) : 4 - index
  }
  const runners = origins.map((name, index) => ({ name, index }))
    .filter(({ name }) => reading.codes[name] === "H")
    .sort((a, b) => at(a.index) - at(b.index)).slice(needed)
  const counts = [...reading.counts]
  const codes = { ...reading.codes }
  for (const { name, index } of runners) {
    counts[index] = false
    codes[name] = "h"
  }
  return { ...reading, counts, codes }
}
