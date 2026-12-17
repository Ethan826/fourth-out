import { Array as Arr, HashSet, Option, Predicate, Record as Rec } from "effect"
import { DestinationKind, RunnerOrigin } from "../domain/bases.ts"
import { GameEndReason, GameStatusTag } from "../domain/game-status.ts"
import { Half, Team } from "../domain/game.ts"
import { BatterResult, PlayMark } from "../domain/plays.ts"
import type { ResolvedPlay, ResolvedOutcomes } from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import { originOrder } from "./places.ts"
import { outsPerHalf } from "./resolve.ts"

/** Innings scheduled in the 2026 regular season (OBR rule 7.01(a)). */
const regulationInnings = 9

/** The home lead in runs, negative if the visitors lead (section 8.5). */
export const homeLead = (score: GameState["score"]): number =>
  score[Team.enums.HomeTeam] - score[Team.enums.VisitingTeam]

/** Whether this is a bottom half that can end on the winning run (8.5). */
const canWalkOff = (state: GameState): boolean =>
  state.inning >= regulationInnings && state.half === Half.enums.Bottom

/** The derived status after the play's runs and outs (OBR rule 7.01). */
export const statusAfterPlay = (state: GameState): GameState["status"] => {
  const lead = homeLead(state.score)
  if (canWalkOff(state) && lead > 0) {
    return { _tag: GameStatusTag.enums.GameEnded,
      reason: GameEndReason.enums.WalkOff }
  }
  if (state.inning < regulationInnings || state.outs < outsPerHalf) {
    return state.status
  }
  const over = state.half === Half.enums.Top ? lead > 0 : lead !== 0
  return over ? { _tag: GameStatusTag.enums.GameEnded,
    reason: GameEndReason.enums.Regulation } : state.status
}

/** Whether this crossing can count under the third-out rule (section 7.6). */
const counts = (outcomes: ResolvedOutcomes) => (origin: RunnerOrigin) =>
  Option.exists(outcomes[origin], ({ destination }) =>
    Predicate.isTagged(destination, DestinationKind.enums.Home) &&
    destination.counted)

/**
 * Order counted crossings from the lead runner back (OBR 7.01(e)).
 * The step already refuses a stated crossing ahead of a lead runner
 * who also crosses (OBR 5.09(b)(9)).
 */
const crossingsInOrder = (outcomes: ResolvedOutcomes) =>
  Arr.filter(Arr.reverse(originOrder), counts(outcomes))

/** The out-of-the-park exception requires the batter to score (7.01(e)(3)). */
const allRunsAllowed = (
  play: ResolvedPlay["play"], outcomes: ResolvedOutcomes,
) =>
  "result" in play && play.result === BatterResult.enums.HomeRun &&
  !HashSet.has(play.marks, PlayMark.enums.InsideTheParkHomeRun) &&
  counts(outcomes)(RunnerOrigin.enums.Batter)

/** Stop counting at the winning run, after scoring the third out (8.5). */
export const limitWalkOffRuns = (
  state: GameState, play: ResolvedPlay["play"], outcomes: ResolvedOutcomes,
): ResolvedOutcomes => {
  if (!canWalkOff(state) || allRunsAllowed(play, outcomes)) return outcomes
  const runsNeeded = 1 - homeLead(state.score)
  const crossings = crossingsInOrder(outcomes)
  const afterWinning = Arr.drop(crossings, runsNeeded)
  const limit = (
    outcome: ResolvedOutcomes[RunnerOrigin], origin: RunnerOrigin,
  ) =>
    Arr.contains(afterWinning, origin)
      ? Option.map(outcome, (each) => ({
        ...each,
        destination: { _tag: DestinationKind.enums.Home, counted: false },
      }))
      : outcome
  return Rec.map(outcomes, limit)
}
