/**
 * The step (design section 8.2): `start` takes the effective setup to
 * the state before any event, and `step` takes a state and one effective
 * event to the next state or to one named refusal. It is total, never
 * throws, and never applies part of an event: it computes the whole next
 * state and returns it only if every check passed (ruling 10). The order
 * of the checks, when one event breaks several rules, is written here
 * and nowhere else (coordinator ruling R1, item 2, lettered a to m).
 */
import { Match, Option, Result } from "effect"
import type {
  EffectiveEvent,
  EffectiveSetup,
  EventRef,
} from "../domain/effective.ts"
import {
  GameEventKinds,
  type BatterPlay,
  type GameEvent,
  type ResponsibilityOverride,
  type RunnerPlay,
} from "../domain/events.ts"
import type { GameSetup } from "../domain/game.ts"
import type { KnownCount, PitchOutcome } from "../domain/pitch.ts"
import type { Applied, GameState } from "../domain/state.ts"
import { conflictWithAward } from "./awards.ts"
import { afterBatterPlay, afterRunnerPlay, charged } from "./half-inning.ts"
import {
  BattingOutOfTurnNotSupported,
  IllegalLineup,
  LaterTranches,
  RunnerNotOnBase,
  type Inconsistency,
} from "./inconsistencies.ts"
import { checkLineupCards, type IllegalLineupCard } from "./lineup-card.ts"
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
  batterPlayTerms,
  resolutionOf,
  runnerPlayTerms,
  type Play,
} from "./play-terms.ts"
import {
  crossingOnThirdOut,
  resolveOutcomes,
  runnerPassed,
  runnersOnOneBase,
  tooManyOuts,
} from "./resolve.ts"
import { claimsOf, conflictingParts, emptyBaseNamed } from "./runner-claims.ts"
import { initialState } from "./sides.ts"
import {
  batterPlayForLater,
  beyondSupport,
  notYet,
  runnerPlayForLater,
} from "./support.ts"

export * from "./inconsistencies.ts"

/** A check of the order: none when it passes, or its refusal. */
type Check = Option.Option<Inconsistency>

/** What the step gives: the next state, or one refusal. */
type Stepped = Result.Result<Applied, Inconsistency>

/**
 * The state before any event (design section 8.2), or `IllegalLineup`
 * with the setup entry and the version in force, copied unchanged, when
 * a lineup card breaks a relation of design section 7.8.
 */
export const start = (
  setup: EffectiveSetup<GameSetup>,
): Result.Result<GameState, IllegalLineup> =>
  Result.mapBoth(checkLineupCards(setup.setup), {
    onFailure: (card: IllegalLineupCard) =>
      new IllegalLineup({
        setup: setup.entry,
        version: setup.version,
        team: card.team,
        reason: card.reason,
      }),
    onSuccess: initialState,
  })

/**
 * The next state after one event, or the first refusal in the order of
 * coordinator ruling R1, item 2 (design sections 8.2 to 8.6). Check (a),
 * the end of T04's support, comes before every kind of event.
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

/** Each kind of event, after check (a). */
const stepOfKind = (
  state: GameState,
  ref: EventRef,
  event: GameEvent,
): Stepped =>
  Match.value(event).pipe(
    Match.tagsExhaustive({
      [GameEventKinds.Pitch]: ({ outcome }) => stepPitch(state, ref, outcome),
      [GameEventKinds.ObservedCount]: (count) =>
        stepObservedCount(state, ref, count),
      [GameEventKinds.PickoffThrow]: () =>
        applied(
          withPlate(state, afterThrowOrRunnerPlay(state.plateAppearance, ref)),
        ),
      [GameEventKinds.Comment]: () =>
        applied(withPlate(state, noted(state.plateAppearance, ref))),
      [GameEventKinds.ResponsibilityOverride]: (override) =>
        stepOverride(state, ref, override),
      [GameEventKinds.BattingOrderAdjustment]: () =>
        Result.fail(new BattingOutOfTurnNotSupported({ event: ref })),
      [GameEventKinds.Substitution]: () =>
        Result.fail(notYet(ref, LaterTranches.T06)),
      [GameEventKinds.GameCalled]: () =>
        Result.fail(notYet(ref, LaterTranches.T06)),
      [GameEventKinds.RunnerPlay]: (play) => stepRunnerPlay(state, ref, play),
      [GameEventKinds.BatterPlay]: (play) => stepBatterPlay(state, ref, play),
    }),
  )

/** A pitch: check (e), then the count and the pending result (8.3). */
const stepPitch = (state: GameState, ref: EventRef, outcome: PitchOutcome) =>
  Result.flatMap(passing(pitchAfterEnd(state.plateAppearance, ref)), () =>
    applied(withPlate(state, afterPitch(state.plateAppearance, ref, outcome))),
  )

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

/** Checks (h) to (m) of a play, then its resolved outcomes (7.7). */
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
    yield* passing(crossingOnThirdOut(state, ref, outcomes))
    return outcomes
  })

/** A runner play: checks (c) and (g), then (h) to (m), then the state. */
const stepRunnerPlay = (
  state: GameState,
  ref: EventRef,
  play: typeof RunnerPlay.Type,
): Stepped =>
  Result.gen(function* () {
    yield* passing(runnerPlayForLater(ref, play))
    yield* passing(noPitchBefore(state.plateAppearance, ref, play.timing))
    const terms = runnerPlayTerms(state, play)
    const outcomes = yield* resolvePlay(state, ref, terms)
    return {
      after: afterRunnerPlay(state, ref, outcomes),
      resolution: Option.some(resolutionOf(state, play, outcomes)),
    }
  })

/** A batter play: checks (c) to (f), then (h) to (m), then the state. */
const stepBatterPlay = (
  state: GameState,
  ref: EventRef,
  play: typeof BatterPlay.Type,
): Stepped =>
  Result.gen(function* () {
    const plate = state.plateAppearance
    yield* passing(batterPlayForLater(ref, play))
    yield* passing(assertedBatterMismatch(plate, ref, play))
    yield* passing(inconsistentWithPitch(plate, ref, play))
    yield* passing(countShort(plate, ref, play))
    const terms = batterPlayTerms(state, play)
    const outcomes = yield* resolvePlay(state, ref, terms)
    return {
      after: afterBatterPlay(state, ref, outcomes),
      resolution: Option.some(resolutionOf(state, play, outcomes)),
    }
  })
