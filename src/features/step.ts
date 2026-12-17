/**
 * The step (design section 8.2): `start` takes the effective setup to
 * the state before any event, and `step` takes a state and one effective
 * event to the next state or to one named refusal. It is total, never
 * throws, and never applies part of an event: it computes the whole next
 * state and returns it only if every check passed (ruling 10). The order
 * of the checks, when one event breaks several rules, is written here
 * and nowhere else (coordinator ruling R1, item 2, lettered a to p, with
 * task ruling 4, `BatterMayNotRun` between (f) and (h), owner ruling
 * R3, point B, and a crossing before the runner ahead's right after (o),
 * coordinator ruling R8, F1).
 */
import { Match, Option, Result } from "effect"
import type { EffectiveEvent, EventRef } from "../domain/effective.ts"
import {
  GameEventKind,
  type BatterPlay,
  type GameEvent,
  type ResponsibilityOverride,
  type RunnerPlay,
} from "../domain/events.ts"
import type { KnownCount, PitchOutcome } from "../domain/pitch.ts"
import type { Applied, GameState } from "../domain/state.ts"
import { conflictWithAward } from "./awards.ts"
import { runnersOn } from "./batter-awards.ts"
import { balkAlongside, batterStillAtBat } from "./batter-checks.ts"
import { forcesOf } from "./forces.ts"
import { afterBatterPlay, afterRunnerPlay, charged } from "./half-inning.ts"
import {
  BattingOutOfTurnNotSupported,
  LaterTranches,
  RunnerNotOnBase,
  type Inconsistency,
} from "./inconsistencies.ts"
import {
  afterObservedCount,
  afterPitch,
  afterThrowOrRunnerPlay,
  assertedBatterMismatch,
  countShort,
  inconsistentWithPitch,
  noPitchBefore,
  noted,
  pitchAfterEnd,
} from "./plate-appearance.ts"
import {
  crossedBeforeRunnerAhead,
  playOrderInvalid,
  playOrderMissing,
} from "./play-order.ts"
import { batterPlayTerms, runnerPlayTerms, type Play } from "./play-terms.ts"
import {
  resolveOutcomes,
  runnerPassed,
  runnersOnOneBase,
  tooManyOuts,
} from "./resolve.ts"
import { claimsOf, conflictingParts, emptyBaseNamed } from "./runner-claims.ts"
import { forceRemovedInvalid, markInconsistent } from "./out-checks.ts"
import { beyondSupport, notYet } from "./support.ts"
import { scored, thirdOutMade, type Scored } from "./third-out.ts"
import { batterMayNotRun, thirdStrikeMoment } from "./third-strike.ts"

export * from "./inconsistencies.ts"
export { start } from "./start.ts"

/** A check of the order: none when it passes, or its refusal. */
type Check = Option.Option<Inconsistency>

/** What the step gives: the next state, or one refusal. */
type Stepped = Result.Result<Applied, Inconsistency>

/**
 * The next state after one event, or the first refusal in the order of
 * coordinator ruling R1, item 2 (design sections 8.2 to 8.6). Check (a),
 * the end of the step's support, comes before every kind of event.
 */
export const step = (
  state: GameState,
  { ref, event }: EffectiveEvent<GameEvent>,
): Stepped =>
  beyondSupport(state)
    ? Result.fail(notYet(ref, LaterTranches.T06))
    : stepOfKind(state, ref, event)

/** A check as a result: success when it passes. */
const passing = (check: Check): Result.Result<void, Inconsistency> =>
  Option.match(check, { onNone: () => Result.void, onSome: Result.fail })

/** An applied event that is not a play: no resolution. */
const applied = (after: GameState): Stepped =>
  Result.succeed({ after, resolution: Option.none() })

/** The state with a new open plate appearance. */
const withPlate = (
  state: GameState,
  plateAppearance: GameState["plateAppearance"],
): GameState => ({ ...state, plateAppearance })

/** Each kind of event, after check (a); (b) is the reserved and T06's. */
const stepOfKind = (
  state: GameState,
  ref: EventRef,
  event: GameEvent,
): Stepped =>
  Match.value(event).pipe(
    Match.tagsExhaustive({
      [GameEventKind.enums.Pitch]: ({ outcome }) =>
        stepPitch(state, ref, outcome),
      [GameEventKind.enums.ObservedCount]: (count) =>
        stepObservedCount(state, ref, count),
      [GameEventKind.enums.PickoffThrow]: () =>
        applied(
          withPlate(state, afterThrowOrRunnerPlay(state.plateAppearance, ref)),
        ),
      [GameEventKind.enums.Comment]: () =>
        applied(withPlate(state, noted(state.plateAppearance, ref))),
      [GameEventKind.enums.ResponsibilityOverride]: (override) =>
        stepOverride(state, ref, override),
      [GameEventKind.enums.BattingOrderAdjustment]: () =>
        Result.fail(new BattingOutOfTurnNotSupported({ event: ref })),
      [GameEventKind.enums.Substitution]: () =>
        Result.fail(notYet(ref, LaterTranches.T06)),
      [GameEventKind.enums.GameCalled]: () =>
        Result.fail(notYet(ref, LaterTranches.T06)),
      [GameEventKind.enums.RunnerPlay]: (play) =>
        stepRunnerPlay(state, ref, play),
      [GameEventKind.enums.BatterPlay]: (play) =>
        stepBatterPlay(state, ref, play),
    }),
  )

/**
 * A pitch: check (e), then the count, the pending result (8.3), whether
 * the batter could run on it as a third strike (OBR rule 5.05(a)(2)),
 * and the runners when it was thrown (OBR rule 5.06(b)(4)(F)).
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

/**
 * Checks (h) to (p) of a play, then its resolved outcomes (7.7), each
 * crossing counted or not, and its third out (7.6). The third out is
 * worked out once, after the order is checked, for both the marks and
 * the score (design section 8.2).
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
    yield* passing(runnersOnOneBase(ref, outcomes))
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

/** A play's resolution: the play as stated, scored. */
const resolutionOf = (
  play: typeof BatterPlay.Type | typeof RunnerPlay.Type,
  { outcomes, thirdOut }: Scored,
): Applied["resolution"] => Option.some({ play: { play, outcomes }, thirdOut })

/** A runner play: check (g), then (h) to (p), then the state. */
const stepRunnerPlay = (
  state: GameState,
  ref: EventRef,
  play: typeof RunnerPlay.Type,
): Stepped =>
  Result.gen(function* () {
    yield* passing(noPitchBefore(state.plateAppearance, ref, play.timing))
    const terms = runnerPlayTerms(state, play)
    const done = yield* resolvePlay(state, ref, terms)
    return {
      after: afterRunnerPlay(state, ref, done.outcomes),
      resolution: resolutionOf(play, done),
    }
  })

/**
 * A batter play: checks (c) to (f), then whether a strikeout's batter
 * may run (owner ruling R3, point B), then (h) to (p), then the state.
 */
const stepBatterPlay = (
  state: GameState,
  ref: EventRef,
  play: typeof BatterPlay.Type,
): Stepped =>
  Result.gen(function* () {
    const plate = state.plateAppearance
    yield* passing(balkAlongside(ref, play))
    yield* passing(batterStillAtBat(ref, play))
    yield* passing(assertedBatterMismatch(plate, ref, play))
    yield* passing(inconsistentWithPitch(plate, ref, play))
    yield* passing(countShort(plate, ref, play))
    yield* passing(batterMayNotRun(state, ref, play))
    const terms = batterPlayTerms(state, play)
    const done = yield* resolvePlay(state, ref, terms)
    return {
      after: afterBatterPlay(state, ref, done.outcomes, play.result),
      resolution: resolutionOf(play, done),
    }
  })
