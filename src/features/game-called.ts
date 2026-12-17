import { Result } from "effect"
import type { EventRef } from "../domain/effective.ts"
import {
  CallBeforePlay, CalledGameTied, CalledWithVisitorsLeadUnanswered,
  GameNotYetOfficial,
} from "../domain/ending-refusals.ts"
import { GameEndReason, GameStatusTag } from "../domain/game-status.ts"
import { Half, Team, type CallReason } from "../domain/game.ts"
import { PendingResult } from "../domain/pitch.ts"
import type { GameState } from "../domain/state.ts"
import { homeLead } from "./game-ending.ts"
import { applied, type Stepped } from "./step-result.ts"

/** Completed innings that make a called game official (OBR rule 7.01(d)). */
const officialInnings = 5

/** Whether home has scored in the fifth, tying a game called then (7.01(d)). */
const tiedInThisHalf = (state: GameState): boolean =>
  homeLead(state.score) === 0 &&
  state.score[Team.enums.HomeTeam] > state.inningStartScore[Team.enums.HomeTeam]

/** Whether a call is late enough to yield an official game (OBR 7.01(d)). */
const isOfficial = (state: GameState): boolean =>
  state.inning > officialInnings ||
  (state.inning === officialInnings && state.half === Half.enums.Bottom &&
    (homeLead(state.score) > 0 || tiedInThisHalf(state)))

/** Apply a call or give its first refusal, in the order given in step.ts. */
export const stepGameCalled = (
  state: GameState, event: EventRef, callReason: CallReason,
): Stepped => {
  const { inning, half, outs, score, inningStartScore } = state
  const { pending } = state.plateAppearance
  if (pending !== PendingResult.enums.Open) {
    return Result.fail(new CallBeforePlay({ event, pending }))
  }
  if (!isOfficial(state)) {
    return Result.fail(new GameNotYetOfficial({ event, inning, half, outs }))
  }
  const lead = homeLead(score)
  if (lead === 0) return Result.fail(new CalledGameTied({ event, score }))
  if (lead < 0 && homeLead(inningStartScore) >= 0) {
    return Result.fail(new CalledWithVisitorsLeadUnanswered({
      event, inning, half, inningStartScore, score,
    }))
  }
  return applied({ ...state, status: {
    _tag: GameStatusTag.enums.GameEnded,
    reason: GameEndReason.enums.Called,
    callReason,
  } })
}
