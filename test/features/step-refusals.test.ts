// Claim R5: each refusal of design section 8.6 that T04 can reach fires
// on its own case, with every field and the event's reference, and the
// state it was given is unchanged afterwards (ruling 10). Also `start`'s
// IllegalLineup with the identifiers it copies (claim R13's unit test).
// The cases of OutcomeConflictsWithAward are in
// ./step-refusals-awards.test.ts.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Bases, RunnerOrigins } from "../../src/domain/bases.ts"
import type { EffectiveSetup } from "../../src/domain/effective.ts"
import {
  IllegalLineupReasons,
  Teams,
  type GameSetup,
} from "../../src/domain/game.ts"
import { PendingResults, PitchOutcomes } from "../../src/domain/pitch.ts"
import { BatterResults } from "../../src/domain/plays.ts"
import {
  AssertedBatterMismatch,
  BattingOutOfTurnNotSupported,
  ConflictingRunnerParts,
  IllegalLineup,
  NoPitchForRunnerPlay,
  PitchAfterPlateAppearanceEnded,
  PlayInconsistentWithPitch,
  RunnerNotOnBase,
  RunnerPassed,
  RunnersOnOneBase,
  StrikeoutWithoutThreeStrikes,
  TooManyOuts,
  WalkWithoutFourBalls,
  start,
} from "../../src/features/step.ts"
import { legalCard, player, setupWith, slotsOf } from "../support/cards.ts"
import { ref } from "../support/ledger.ts"
import {
  ball,
  between,
  caughtStealing,
  home,
  observed,
  onPitch,
  override,
  reached,
  stolenBase,
  strike,
  strikeout,
  thrown,
  walk,
  wildPitch,
} from "../support/plays.ts"
import {
  battingOrderAdjustment,
  expectRefusal,
  type Case,
} from "../support/refusal-cases.ts"
import { playerId } from "../support/step.ts"

const onFirst = { bases: { [Bases.First]: "d5" } }

describe("start: IllegalLineup copies the setup entry and the version", () => {
  it("refuses a repeated batter: setup, version, team and reason", () => {
    const card = legalCard("none", "h")
    const repeated = {
      ...card,
      slots: slotsOf([...card.slots.slice(0, 8), player("h1")]),
    }
    const setup = setupWith(legalCard("separate", "v"), repeated)
    const effective: EffectiveSetup<GameSetup> = {
      entry: ref("1@A"),
      version: ref("5@B"),
      setup,
      versions: [ref("1@A"), ref("5@B")],
    }
    expect(start(effective)).toEqual(
      Result.fail(
        new IllegalLineup({
          setup: ref("1@A"),
          version: ref("5@B"),
          team: Teams.HomeTeam,
          reason: IllegalLineupReasons.DuplicateBatter,
        }),
      ),
    )
  })
})

/** The rows of section 8.6 that T04 reaches, each on its own case. */
const cases: ReadonlyArray<Case> = [
  {
    name: "AssertedBatterMismatch: stated and expected",
    seed: {},
    events: [walk("d2")],
    refusal: (event) =>
      new AssertedBatterMismatch({
        event,
        stated: playerId("d2"),
        expected: playerId("d1"),
      }),
  },
  {
    name: "RunnerNotOnBase: a stated outcome for an empty base",
    seed: onFirst,
    events: [between([wildPitch], { [Bases.Second]: reached(Bases.Third) })],
    refusal: (event) => new RunnerNotOnBase({ event, origin: Bases.Second }),
  },
  {
    name: "RunnerNotOnBase: an implied runner, an outcome stated for another",
    seed: onFirst,
    events: [
      ball,
      onPitch([stolenBase(Bases.Third)], {
        [Bases.First]: reached(Bases.Second),
      }),
    ],
    refusal: (event) => new RunnerNotOnBase({ event, origin: Bases.Second }),
  },
  {
    name: "RunnerNotOnBase: a responsibility override of an empty base",
    seed: onFirst,
    events: [override(Bases.Third, "relief1")],
    refusal: (event) => new RunnerNotOnBase({ event, origin: Bases.Third }),
  },
  {
    name: "ConflictingRunnerParts: two parts imply the runner on first",
    seed: onFirst,
    events: [
      ball,
      onPitch([stolenBase(Bases.Second), caughtStealing(Bases.Second)]),
    ],
    refusal: (event) =>
      new ConflictingRunnerParts({ event, origin: Bases.First }),
  },
  {
    name: "RunnersOnOneBase: an uncaught third strike onto a runner who stays",
    seed: { outs: 2, bases: { [Bases.First]: "d5" } },
    events: [
      strikeout("d1", {
        runners: { [RunnerOrigins.Batter]: reached(Bases.First) },
      }),
    ],
    refusal: (event) =>
      new RunnersOnOneBase({
        event,
        base: Bases.First,
        origins: [RunnerOrigins.Batter, Bases.First],
      }),
  },
  {
    name: "RunnerPassed: the runner from first ends ahead of second's",
    seed: { bases: { [Bases.First]: "d5", [Bases.Second]: "d6" } },
    events: [
      ball,
      onPitch([wildPitch], {
        [Bases.First]: home(),
        [Bases.Second]: reached(Bases.Third),
      }),
    ],
    refusal: (event) =>
      new RunnerPassed({ event, origin: Bases.First, passed: Bases.Second }),
  },
  {
    name: "TooManyOuts: the total the play would make",
    seed: { outs: 2, bases: { [Bases.First]: "d5" } },
    events: [strikeout("d1", { alongside: [caughtStealing(Bases.Second)] })],
    refusal: (event) => new TooManyOuts({ event, outs: 4 }),
  },
  {
    name: "NoPitchForRunnerPlay: an onPitch play as the plate appearance opens",
    seed: onFirst,
    events: [onPitch([wildPitch], { [Bases.First]: reached(Bases.Second) })],
    refusal: (event) => new NoPitchForRunnerPlay({ event }),
  },
  {
    name: "PitchAfterPlateAppearanceEnded: a pitch after the fourth ball",
    seed: {},
    events: [ball, ball, ball, ball, strike],
    refusal: (event) =>
      new PitchAfterPlateAppearanceEnded({
        event,
        pending: PendingResults.FourthBall,
      }),
  },
  {
    name: "PitchAfterPlateAppearanceEnded: a count observed after a ball hit",
    seed: {},
    events: [thrown(PitchOutcomes.InPlay), observed(1, 1)],
    refusal: (event) =>
      new PitchAfterPlateAppearanceEnded({
        event,
        pending: PendingResults.BallInPlay,
      }),
  },
  {
    name: "WalkWithoutFourBalls: the count",
    seed: {},
    events: [ball, ball, strike, walk("d1")],
    refusal: (event) =>
      new WalkWithoutFourBalls({ event, count: { balls: 2, strikes: 1 } }),
  },
  {
    name: "StrikeoutWithoutThreeStrikes: the count",
    seed: {},
    events: [ball, strike, strikeout("d1")],
    refusal: (event) =>
      new StrikeoutWithoutThreeStrikes({
        event,
        count: { balls: 1, strikes: 1 },
      }),
  },
  {
    name: "PlayInconsistentWithPitch: the pending result and the result",
    seed: {},
    events: [thrown(PitchOutcomes.HitBatter), walk("d1")],
    refusal: (event) =>
      new PlayInconsistentWithPitch({
        event,
        pending: PendingResults.PitchHitBatter,
        result: BatterResults.Walk,
      }),
  },
  {
    name: "BattingOutOfTurnNotSupported: the reserved kind",
    seed: {},
    events: [battingOrderAdjustment],
    refusal: (event) => new BattingOutOfTurnNotSupported({ event }),
  },
]

describe("claim R5: each refusal on its own case, the state unchanged", () => {
  it.each(cases.map((each) => [each.name, each] as const))("%s", (_, each) => {
    expectRefusal(each)
  })
})
