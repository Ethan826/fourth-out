import { Option, Predicate, Result } from "effect"
import { Base } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import { PlacedRunnerNotAllowed } from "../domain/ending-refusals.ts"
import type { PlayerId } from "../domain/players.ts"
import { ReachedOnTag, type GameState, type RunnerOnBase } from
  "../domain/state.ts"
import type { Battery } from "./defense.ts"
import { noted } from "./plate-appearance.ts"
import { batterIn, battingTeam, pitcherOf } from "./sides.ts"
import { applied, type Stepped } from "./step-result.ts"

/** The first inning with a runner placed on second (OBR 7.01(b)(2)). */
const firstExtraInning = 10
const second = Base.enums.Second

/** A placed runner before the half's first action (design section 8.1). */
const newRunner = (player: PlayerId): RunnerOnBase => ({
  player,
  reachedOn: { _tag: ReachedOnTag.enums.PlacedOnBase },
  pitcher: Option.none(),
  catcher: Option.none(),
  responsiblePitcher: Option.none(),
})

/** Put the runner on second at the start of an extra half (OBR 7.01(b)(2)). */
export const placeRunner = (state: GameState): GameState => {
  if (state.inning < firstExtraInning) return state
  const batting = battingTeam(state.half)
  const player = batterIn(state.lineups[batting], state.due[batting] - 1)
  return { ...state, bases: { ...state.bases, [second]: Option.some(
    newRunner(player),
  ) } }
}

/** A placed runner awaiting the first pitch or play (design section 8.1). */
const unchargedPlacement = (runner: RunnerOnBase): boolean =>
  Predicate.isTagged(runner.reachedOn, ReachedOnTag.enums.PlacedOnBase) &&
  Option.isNone(runner.pitcher)

/** Commit the battery to the placed runner on the first field action (8.1). */
export const setPlacedBattery = (state: GameState, battery: Battery) => {
  const bind = (runner: RunnerOnBase): RunnerOnBase =>
    unchargedPlacement(runner) ? {
      ...runner, pitcher: Option.some(battery.pitcher),
      catcher: Option.some(battery.catcher),
    } : runner
  return { ...state, bases: {
    ...state.bases, [second]: Option.map(state.bases[second], bind),
  } }
}

/** Whether the team can choose this runner under OBR rule 7.01(b)(2)(B). */
const choiceAllowed = (state: GameState, player: PlayerId): boolean => {
  const batting = battingTeam(state.half)
  const lineup = state.lineups[batting]
  const pitcher = pitcherOf(lineup)
  const pitcherRunning = (runner: RunnerOnBase): boolean =>
    unchargedPlacement(runner) && Option.contains(pitcher, runner.player)
  const priorSlot = state.due[batting] - 1
  return state.inning >= firstExtraInning &&
    Option.exists(state.bases[second], pitcherRunning) &&
    player === batterIn(lineup, priorSlot - 1)
}

/** Replace the pitcher as the placed runner (OBR rule 7.01(b)(2)(B)). */
export const stepPlacedRunner = (
  state: GameState, event: EventRef, player: PlayerId,
): Stepped => choiceAllowed(state, player)
  ? applied({
    ...state,
    bases: { ...state.bases, [second]: Option.some(newRunner(player)) },
    plateAppearance: noted(state.plateAppearance, event),
  })
  : Result.fail(new PlacedRunnerNotAllowed({ event, player }))
