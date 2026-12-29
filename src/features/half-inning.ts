/**
 * What an applied play does to the state (design sections 8.4 and 8.5):
 * runners move, runs score, outs count, a batter play closes the plate
 * appearance and brings up the next batter (but for a foul-fly error),
 * and three outs end the half-inning.
 */
import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect"
import { Base, RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import { Half } from "../domain/game.ts"
import { PendingResult } from "../domain/pitch.ts"
import { completesAtBat, type BatterResult } from "../domain/plays.ts"
import type {
  ResolvedOutcome,
  ResolvedOutcomes,
} from "../domain/resolution.ts"
import { ReachedOnTag, type GameState, type RunnerOnBase } from
  "../domain/state.ts"
import type { Battery } from "./defense.ts"
import { statusAfterPlay } from "./game-ending.ts"
import { placeRunner } from "./placed-runner.ts"
import { afterThrowOrRunnerPlay, noted } from "./plate-appearance.ts"
import { baseOf, originOrder } from "./places.ts"
import {
  outsAfter, outsPerHalf, runsOf, staysUnstated,
} from "./resolve.ts"
import {
  battingTeam,
  plateAppearanceDue,
  slotAfter,
} from "./sides.ts"

/**
 * The state after a responsibility override (design section 7.9): the
 * runner on `base` is charged to `pitcher`, and nothing else changes but
 * the plate appearance's first event.
 */
export const charged = (
  state: GameState,
  ref: EventRef,
  base: Base,
  runner: RunnerOnBase,
  pitcher: RunnerOnBase["player"],
): GameState => ({
  ...state,
  plateAppearance: noted(state.plateAppearance, ref),
  bases: {
    ...state.bases,
    [base]: Option.some({
      ...runner,
      responsiblePitcher: Option.some(pitcher),
    }),
  },
})

/**
 * The state after a batter play (design section 8.4): the play's moves,
 * then the next batter, then the end of the half if it has three outs.
 * A foul-fly error completes no plate appearance (task ruling 1): the
 * batter stays at the plate with his count and his slot due, the pending
 * result is `open`, and no pitch is just before the next event; a third
 * out on it ends the half with him still due.
 */
export const afterBatterPlay = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
  result: BatterResult,
  battery: Battery,
): GameState =>
  completesAtBat(result)
    ? pipe(moved(state, ref, outcomes, battery), nextBatterUp, halfEndedIfOver)
    : halfEndedIfOver(stillAtBat(moved(state, ref, outcomes, battery), ref))

/**
 * The state after a runner play: the play's moves, the plate appearance
 * still open with no pitch just before, then the end of the half if it
 * has three outs, with the batter still due (section 8.4).
 */
export const afterRunnerPlay = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
  battery: Battery,
): GameState => {
  const after = moved(state, ref, outcomes, battery)
  return halfEndedIfOver({
    ...after,
    plateAppearance: afterThrowOrRunnerPlay(after.plateAppearance, ref),
  })
}

/** The runner each origin brings to the play: the batter is a new runner. */
const runnerFrom = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
  battery: Battery,
) => {
  const batterAsRunner = (player: RunnerOnBase["player"]): RunnerOnBase => ({
    player,
    reachedOn: { _tag: ReachedOnTag.enums.ReachedOnPlay, event: ref },
    pitcher: Option.some(battery.pitcher),
    catcher: Option.some(battery.catcher),
    responsiblePitcher: Option.none(),
  })
  return {
    [RunnerOrigin.enums.Batter]: Option.map(
      outcomes[RunnerOrigin.enums.Batter],
      (each) => batterAsRunner(each.runner),
    ),
    ...state.bases,
  }
}

/**
 * The bases after a play: each runner who ends safe on a base, with his
 * reach reference, his pitcher, his catcher and any override. A base a
 * third-out play leaves shared holds the runner who moved onto it, not
 * the one who stayed unstated (design section 7.7, owner ruling of
 * 2026-12-19); it matters only when the play ends the game (8.5).
 */
const basesAfter = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
  battery: Battery,
): GameState["bases"] => {
  const runners = runnerFrom(state, ref, outcomes, battery)
  const isOn = (base: Base) => (each: ResolvedOutcome) =>
    Option.exists(baseOf(each.destination), (ended) => ended === base)
  const movedOn = (base: Base) => (origin: RunnerOrigin) =>
    Option.exists(outcomes[origin], (each) =>
      isOn(base)(each) && !staysUnstated(origin, each))
  const endedOn = (base: Base) => (origin: RunnerOrigin) =>
    Option.exists(outcomes[origin], isOn(base))
  const holderOf = (base: Base) =>
    Option.orElse(Arr.findFirst(originOrder, movedOn(base)), () =>
      Arr.findFirst(originOrder, endedOn(base)))
  const endsOn = (base: Base): Option.Option<RunnerOnBase> =>
    Option.flatMap(holderOf(base), (origin) => runners[origin])
  return {
    [Base.enums.First]: endsOn(Base.enums.First),
    [Base.enums.Second]: endsOn(Base.enums.Second),
    [Base.enums.Third]: endsOn(Base.enums.Third),
  }
}

/** The state with the plays' runs, outs and runners, the half still open. */
const moved = (
  state: GameState,
  ref: EventRef,
  outcomes: ResolvedOutcomes,
  battery: Battery,
): GameState => {
  const team = battingTeam(state.half)
  return {
    ...state,
    outs: outsAfter(state, outcomes),
    score: { ...state.score, [team]: state.score[team] + runsOf(outcomes) },
    bases: basesAfter(state, ref, outcomes, battery),
  }
}

/** The state with the batter still at the plate after a foul-fly error. */
const stillAtBat = (state: GameState, ref: EventRef): GameState => ({
  ...state,
  plateAppearance: {
    ...afterThrowOrRunnerPlay(state.plateAppearance, ref),
    pending: PendingResult.enums.Open,
    mayRunOnThirdStrike: Option.none(),
  },
})

/** The state with the batting team's next batter due and at the plate. */
const nextBatterUp = (state: GameState): GameState => {
  const team = battingTeam(state.half)
  const next = slotAfter(state.lineups[team], state.due[team])
  const due = { ...state.due, [team]: next }
  return {
    ...state,
    due,
    plateAppearance: plateAppearanceDue({ ...state, due }),
  }
}

/**
 * The state after three outs (design sections 8.4 and 8.5): bases clear,
 * outs reset, the other side bats with its due batter, and a new inning's
 * top half records the score it began with. The batter at the plate when
 * a third out is made on the bases keeps his slot due, so he leads off
 * his team's next half (OBR rule 5.04(a)(3); coordinator ruling 5).
 */
const halfEnded = (state: GameState): GameState => {
  const bottomEnded = state.half === Half.enums.Bottom
  const next: GameState = {
    ...state,
    inning: bottomEnded ? state.inning + 1 : state.inning,
    half: bottomEnded ? Half.enums.Top : Half.enums.Bottom,
    outs: 0,
    inningStartScore: bottomEnded ? state.score : state.inningStartScore,
    bases: Rec.map(state.bases, () => Option.none()),
  }
  return placeRunner({ ...next, plateAppearance: plateAppearanceDue(next) })
}

/** End the game first, or begin the next half after three outs (8.5). */
const halfEndedIfOver = (state: GameState): GameState => {
  const status = statusAfterPlay(state)
  if (Predicate.isTagged(status, GameStatusTag.enums.GameEnded)) {
    return { ...state, status }
  }
  return state.outs >= outsPerHalf ? halfEnded(state) : state
}
