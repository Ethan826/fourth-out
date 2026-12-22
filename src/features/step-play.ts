import { Option, Result } from "effect"
import type { EventRef } from "../domain/effective.ts"
import type { BatterPlay, RunnerPlay } from "../domain/events.ts"
import type { Applied, GameState } from "../domain/state.ts"
import { conflictWithAward } from "./awards.ts"
import { balkAlongside, batterStillAtBat } from "./batter-checks.ts"
import type { Battery } from "./defense.ts"
import { limitWalkOffRuns } from "./game-ending.ts"
import { forcesOf } from "./forces.ts"
import { afterBatterPlay, afterRunnerPlay } from "./half-inning.ts"
import { forceRemovedInvalid, markInconsistent } from "./out-checks.ts"
import {
  assertedBatterMismatch, countShort, inconsistentWithPitch, noPitchBefore,
} from "./plate-appearance.ts"
import {
  crossedBeforeRunnerAhead, playOrderInvalid, playOrderMissing,
} from "./play-order.ts"
import { batterPlayTerms, runnerPlayTerms, type Play } from "./play-terms.ts"
import {
  resolveOutcomes, runnerPassed, runnersOnOneBase, tooManyOuts,
} from "./resolve.ts"
import { claimsOf, conflictingParts, emptyBaseNamed } from "./runner-claims.ts"
import { passing, type Stepped } from "./step-result.ts"
import { scored, thirdOutMade, type Scored } from "./third-out.ts"
import { batterMayNotRun } from "./third-strike.ts"

/**
 * Shared play checks listed in step.ts, then the outcomes and the third out,
 * computed once for both the marks and the score (sections 7.6, 7.7, 8.2).
 */
const resolvePlay = (state: GameState, ref: EventRef, play: Play) =>
  Result.gen(function* () {
    yield* passing(emptyBaseNamed(state, ref, play.stated, play.parts))
    yield* passing(conflictingParts(ref, play.stated, play.parts))
    const claims = claimsOf(play.stated, play.parts)
    const award = play.awardFor(claims)
    yield* passing(
      Option.flatMap(award, (each) => conflictWithAward(ref, claims, each)),
    )
    const outcomes = resolveOutcomes(state, claims, play.batter, award)
    yield* passing(runnersOnOneBase(state, ref, outcomes))
    yield* passing(runnerPassed(ref, outcomes))
    yield* passing(tooManyOuts(state, ref, outcomes))
    const forces = forcesOf(state, outcomes, play.struckOut)
    yield* passing(forceRemovedInvalid(ref, forces, outcomes))
    yield* passing(playOrderMissing(state, ref, outcomes))
    yield* passing(playOrderInvalid(ref, outcomes))
    yield* passing(crossedBeforeRunnerAhead(ref, outcomes))
    const made = thirdOutMade(state, forces, outcomes)
    yield* passing(markInconsistent(ref, play.marks, forces, outcomes, made))
    return scored(made, outcomes)
  })

/** A play's resolution: the play as stated, scored (section 8.2). */
const resolutionOf = (
  play: typeof BatterPlay.Type | typeof RunnerPlay.Type,
  { outcomes, thirdOut }: Scored,
): Applied["resolution"] => Option.some({ play: { play, outcomes }, thirdOut })

/** Apply the walk-off scoring limit to the checked outcomes (section 8.5). */
const finalScoreOf = (
  state: GameState, play: typeof BatterPlay.Type | typeof RunnerPlay.Type,
  done: Scored,
): Scored => ({
  ...done, outcomes: limitWalkOffRuns(state, play, done.outcomes),
})

/** Check and score a runner play (8.2). See step.ts for check order. */
export const stepRunnerPlay = (
  state: GameState,
  ref: EventRef,
  play: typeof RunnerPlay.Type,
  battery: Battery,
): Stepped =>
  Result.gen(function* () {
    yield* passing(noPitchBefore(state.plateAppearance, ref, play.timing))
    const terms = runnerPlayTerms(state, play)
    const scoredPlay = yield* resolvePlay(state, ref, terms)
    const done = finalScoreOf(state, play, scoredPlay)
    return {
      after: afterRunnerPlay(state, ref, done.outcomes, battery),
      resolution: resolutionOf(play, done),
    }
  })

/** The count check (f) of a batter play, which a mark may answer. */
export type CountCheck = typeof countShort

/**
 * The count check of a play whose mark answers it (T06g ruling 3): the
 * walk or strikeout stands on the count it has.
 */
export const countAnswered: CountCheck = () => Option.none()

/**
 * Check and score a batter play (8.2). See step.ts for check order. The
 * count check is `countShort` unless a mark answers it.
 */
export const stepBatterPlay = (
  state: GameState,
  ref: EventRef,
  play: typeof BatterPlay.Type,
  battery: Battery,
  countCheck: CountCheck = countShort,
): Stepped =>
  Result.gen(function* () {
    const plate = state.plateAppearance
    yield* passing(balkAlongside(ref, play))
    yield* passing(batterStillAtBat(ref, play))
    yield* passing(assertedBatterMismatch(plate, ref, play))
    yield* passing(inconsistentWithPitch(plate, ref, play))
    yield* passing(countCheck(plate, ref, play))
    yield* passing(batterMayNotRun(state, ref, play))
    const terms = batterPlayTerms(state, play)
    const scoredPlay = yield* resolvePlay(state, ref, terms)
    const done = finalScoreOf(state, play, scoredPlay)
    return {
      after: afterBatterPlay(state, ref, done.outcomes, play.result, battery),
      resolution: resolutionOf(play, done),
    }
  })
