/**
 * Replay one event atomically (sections 7.8 and 8.2 to 8.6).
 *
 * Check order follows coordinator ruling R1, item 2, lettered (a) to (p),
 * owner ruling R3, point B, coordinator ruling R8, F1, and T06a ruling 10.
 *
 * All events except comments start with (a), whether the game ended. Pitches,
 * pickoff throws, runner plays and batter plays then check the fielding
 * team for DefenseIncomplete, followed by LineupInconsistent. This file
 * runs the game status check and calls defense.ts for the lineup checks.
 *
 * The remaining checks handled here depend on the event.
 *
 * - Pitch and observed count check (e), whether a play is owed.
 * - Pickoff throw and comment have no further checks.
 * - Responsibility override checks (h), whether its base has a runner.
 * - Batting order adjustment gives BattingOutOfTurnNotSupported.
 * - Game called checks CallBeforePlay, GameNotYetOfficial, CalledGameTied,
 *   and CalledWithVisitorsLeadUnanswered in that order.
 * - A placed runner choice checks PlacedRunnerNotAllowed.
 *
 * substitution.ts checks SubstitutionBeforePlay, RoleNotForSide,
 * ReentryNotAllowed, PitcherAsDesignatedHitterAfterStart,
 * DesignatedHitterRoleNotAvailable, PitcherMayNotReturn, BattingSlotChanged,
 * PitcherMayPinchOnlyForDesignatedHitter, then NobodyToPinchFor.
 *
 * step-play.ts handles the remaining checks for runner and batter plays.
 *
 * - Runner play checks (g), the required preceding pitch, then the shared
 *   play checks below.
 * - Batter play checks for a balk alongside, a batter still at bat (c),
 *   a mismatched asserted batter (d), result inconsistent with the pitch
 *   (e), a short count (f), and ineligibility to run on a third strike,
 *   then the shared play checks below.
 *
 * The shared play checks start at (h) with a named empty base, conflicting
 * parts, award conflict, runners on one base, runner passing, excess outs,
 * invalid force removal, missing order and invalid order (o). A crossing
 * before the runner ahead is checked next, followed by inconsistent marks (p).
 */
import { Match, Option, Predicate, Record as Rec, Result } from "effect"
import type { EffectiveEvent, EventRef } from "../domain/effective.ts"
import { EventAfterGameEnded } from "../domain/ending-refusals.ts"
import {
  GameEventKind,
  type GameEvent,
  type ResponsibilityOverride,
} from "../domain/events.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import type { KnownCount, PitchOutcome } from "../domain/pitch.ts"
import type { GameState } from "../domain/state.ts"
import { participated } from "./appearance-entries.ts"
import { runnersOn } from "./batter-awards.ts"
import { checkDefense, type Battery } from "./defense.ts"
import { stepGameCalled } from "./game-called.ts"
import { charged } from "./half-inning.ts"
import {
  BattingOutOfTurnNotSupported,
  RunnerNotOnBase,
} from "./inconsistencies.ts"
import { setPlacedBattery, stepPlacedRunner } from "./placed-runner.ts"
import {
  afterObservedCount,
  afterPitch,
  afterThrowOrRunnerPlay,
  noted,
  pitchAfterEnd,
} from "./plate-appearance.ts"
import { fieldingTeam } from "./sides.ts"
import { stepBatterPlay, stepRunnerPlay } from "./step-play.ts"
import { applied, passing, type Stepped } from "./step-result.ts"
import { stepSubstitution } from "./substitution.ts"
import { closeSubstitutionRun } from "./substitution-lineup.ts"
import { thirdStrikeMoment } from "./third-strike.ts"

export * from "../domain/lineup-refusals.ts"
export * from "../domain/ending-refusals.ts"
export * from "./inconsistencies.ts"
export { start } from "./start.ts"

/**
 * The next state or the first refusal, in check order (sections 8.2 to 8.6).
 * Check (a), the end of the game, permits only comments to follow.
 */
export const step = (
  state: GameState,
  { ref, event }: EffectiveEvent<GameEvent>,
): Stepped =>
  Predicate.isTagged(state.status, GameStatusTag.enums.GameEnded)
    ? afterGameEnded(state, ref, event)
    : stepOfKind(state, ref, event)

/** Comments after the game are accepted without changing state (8.5). */
const afterGameEnded = (
  state: GameState, event: EventRef, input: GameEvent,
): Stepped => Predicate.isTagged(input, GameEventKind.enums.Comment)
  ? applied(state)
  : Result.fail(new EventAfterGameEnded({ event }))

/** The state with a new open plate appearance (section 8.4). */
const withPlate = (
  state: GameState,
  plateAppearance: GameState["plateAppearance"],
): GameState => ({ ...state, plateAppearance })

/**
 * Gate field actions on the defense, provisionally close both runs and
 * mark participation (rulings 10, 11). See the file header for check order.
 * Scoring commits the changes only on success (section 8.2).
 */
const onField = (
  state: GameState,
  ref: EventRef,
  score: (ready: GameState, battery: Battery) => Stepped,
): Stepped => {
  const defense = fieldingTeam(state.half)
  return Result.flatMap(checkDefense(state.lineups[defense], defense, ref),
    (battery) => score({
      ...setPlacedBattery(state, battery),
      lineups: Rec.map(state.lineups, closeSubstitutionRun),
      plateAppearance: participated(state.plateAppearance),
    }, battery))
}

/** Each kind of event after check (a), with field actions gated first. */
const stepOfKind = (
  state: GameState,
  ref: EventRef,
  event: GameEvent,
): Stepped =>
  Match.value(event).pipe(
    Match.tagsExhaustive({
      [GameEventKind.enums.Pitch]: ({ outcome }) =>
        onField(state, ref, (ready) => stepPitch(ready, ref, outcome)),
      [GameEventKind.enums.ObservedCount]: (count) =>
        stepObservedCount(state, ref, count),
      [GameEventKind.enums.PickoffThrow]: () =>
        onField(state, ref, (ready) => applied(withPlate(
          ready, afterThrowOrRunnerPlay(ready.plateAppearance, ref),
        ))),
      [GameEventKind.enums.Comment]: () =>
        applied(withPlate(state, noted(state.plateAppearance, ref))),
      [GameEventKind.enums.ResponsibilityOverride]: (override) =>
        stepOverride(state, ref, override),
      [GameEventKind.enums.BattingOrderAdjustment]: () =>
        Result.fail(new BattingOutOfTurnNotSupported({ event: ref })),
      [GameEventKind.enums.Substitution]: (change) =>
        stepSubstitution(state, ref, change),
      [GameEventKind.enums.GameCalled]: ({ reason }) =>
        stepGameCalled(state, ref, reason),
      [GameEventKind.enums.PlacedRunner]: ({ player }) =>
        stepPlacedRunner(state, ref, player),
      [GameEventKind.enums.RunnerPlay]: (play) =>
        onField(state, ref,
          (ready, battery) => stepRunnerPlay(ready, ref, play, battery)),
      [GameEventKind.enums.BatterPlay]: (play) =>
        onField(state, ref,
          (ready, battery) => stepBatterPlay(ready, ref, play, battery)),
    }),
  )

/**
 * A pitch: check (e), then the count, pending result and runners when it
 * was thrown (section 8.3, OBR rules 5.05(a)(2) and 5.06(b)(4)(F)).
 */
const stepPitch = (state: GameState, ref: EventRef, outcome: PitchOutcome) =>
  Result.flatMap(passing(pitchAfterEnd(state.plateAppearance, ref)), () => {
    const plate = afterPitch(state.plateAppearance, ref, outcome, {
      mayRunOnThirdStrike: thirdStrikeMoment(state, outcome),
      runnersAtPitch: runnersOn(state),
    })
    return applied(withPlate(state, plate))
  })

/** An observed count: check (e), then the count observed (8.3). */
const stepObservedCount = (
  state: GameState,
  ref: EventRef,
  count: KnownCount,
) =>
  Result.flatMap(passing(pitchAfterEnd(state.plateAppearance, ref)), () =>
    applied(
      withPlate(state, afterObservedCount(state.plateAppearance, ref, count)),
    ),
  )

/**
 * A responsibility override (design section 7.9): check (h) on its base,
 * then the pitcher charged with that runner.
 */
const stepOverride = (
  state: GameState,
  ref: EventRef,
  { base, responsiblePitcher }: typeof ResponsibilityOverride.Type,
): Stepped =>
  Option.match(state.bases[base], {
    onNone: () =>
      Result.fail(new RunnerNotOnBase({ event: ref, origin: base })),
    onSome: (runner) =>
      applied(charged(state, ref, base, runner, responsiblePitcher)),
  })
