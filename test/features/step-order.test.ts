// The order of checks (coordinator ruling R1, item 2): for each
// neighboring pair that one event can break, an event that breaks both
// gives the earlier refusal. Two pairs no event can break: (b, c), since
// the kinds of (b) carry no batter play for (c) to read; and (f, g),
// since (f) reads only a batter play and (g) only a runner play, which
// has no count check. The cases of ruling 3 themselves are in
// ./step-support.test.ts.
import { describe, it } from "@effect/vitest"
import { Bases, PlateBases } from "../../src/domain/bases.ts"
import type { EventRef } from "../../src/domain/effective.ts"
import { Halves } from "../../src/domain/game.ts"
import { PendingResults } from "../../src/domain/pitch.ts"
import { BatterResults } from "../../src/domain/plays.ts"
import { reachedAt } from "../../src/features/places.ts"
import {
  AssertedBatterMismatch,
  BalkAlongsideBatterPlay,
  ConflictingRunnerParts,
  LaterTranches,
  NoPitchForRunnerPlay,
  NotYetSupported,
  OutcomeConflictsWithAward,
  PlayInconsistentWithPitch,
  RunnerNotOnBase,
  RunnerPassed,
  RunnersOnOneBase,
  TooManyOuts,
} from "../../src/features/step.ts"
import {
  battingOrderAdjustment,
  expectRefusal,
  type Case,
} from "../support/refusal-cases.ts"
import {
  balk,
  ball,
  between,
  caughtStealing,
  home,
  onPitch,
  out,
  reached,
  stolenBase,
  strike,
  strikeout,
  walk,
  wildPitch,
} from "../support/plays.ts"
import { playerId } from "../support/step.ts"

// The order (a) to (p): (a) the end of support; (b) the reserved and the
// T06 kinds; (c) a balk alongside, then a stated batter on a foul-fly
// error; (d) the asserted batter; (e) the pending result; (f) the count;
// (g) the pitch before an onPitch play; (h) the runners' origins, then
// two parts for one runner; (i) awards; (j) two runners on one base; (k)
// a runner passed; (l) too many outs; (m) a removed force; (n) a missing
// order; (o) an invalid order; (p) a mark. The pairs inside (c) and from
// (l) on are in ./step-order-plays.test.ts.

/** The refusal for T06. */
const forT06 = (event: EventRef) =>
  new NotYetSupported({ event, tranche: LaterTranches.T06 })

const loaded = {
  bases: { [Bases.First]: "d5", [Bases.Second]: "d6", [Bases.Third]: "d7" },
}

/** Each neighboring pair of the order, with one event that breaks both. */
const pairs: ReadonlyArray<Case> = [
  {
    name: "(a) before (b): batting out of turn after the top of the ninth",
    seed: { inning: 9, half: Halves.Bottom },
    events: [battingOrderAdjustment],
    refusal: forT06,
  },
  {
    name: "(c) before (d): a balk alongside, by another batter",
    seed: { bases: { [Bases.First]: "d5" } },
    events: [strikeout("d2", { alongside: [balk] })],
    refusal: (event) => new BalkAlongsideBatterPlay({ event }),
  },
  {
    name: "(d) before (e): another batter, a strikeout after the fourth ball",
    seed: {},
    events: [ball, ball, ball, ball, strikeout("d2")],
    refusal: (event) =>
      new AssertedBatterMismatch({
        event,
        stated: playerId("d2"),
        expected: playerId("d1"),
      }),
  },
  {
    name: "(e) before (f): a walk after the third strike, with no four balls",
    seed: {},
    events: [strike, strike, strike, walk("d1")],
    refusal: (event) =>
      new PlayInconsistentWithPitch({
        event,
        pending: PendingResults.ThirdStrike,
        result: BatterResults.Walk,
      }),
  },
  {
    name: "(g) before (h): an onPitch play with no pitch, naming an empty base",
    seed: {},
    events: [onPitch([wildPitch], { [Bases.Second]: reached(Bases.Third) })],
    refusal: (event) => new NoPitchForRunnerPlay({ event }),
  },
  {
    name: "(h) origins before (h) conflicting parts",
    seed: { bases: { [Bases.First]: "d5" } },
    events: [
      ball,
      onPitch([
        stolenBase(Bases.Second),
        caughtStealing(Bases.Second),
        stolenBase(Bases.Third),
      ]),
    ],
    refusal: (event) => new RunnerNotOnBase({ event, origin: Bases.Second }),
  },
  {
    name: "(h) conflicting parts before (i) awards",
    seed: { bases: { [Bases.First]: "d5", [Bases.Second]: "d6" } },
    events: [
      between(
        [balk, stolenBase(Bases.Second), caughtStealing(Bases.Second)],
        { [Bases.Second]: reached(Bases.Second) },
      ),
    ],
    refusal: (event) =>
      new ConflictingRunnerParts({ event, origin: Bases.First }),
  },
  {
    name: "(i) awards before (j) two runners on one base",
    seed: { bases: { [Bases.First]: "d5", [Bases.Third]: "d6" } },
    events: [
      ball,
      ball,
      ball,
      ball,
      walk("d1", { runners: { [Bases.First]: reached(Bases.First) } }),
    ],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Bases.First,
        stated: reachedAt(Bases.First),
        awarded: reachedAt(Bases.Second),
      }),
  },
  {
    name: "(j) two runners on one base before (k) a runner passed",
    seed: loaded,
    events: [
      ball,
      onPitch([wildPitch], { [Bases.First]: reached(Bases.Third) }),
    ],
    refusal: (event) =>
      new RunnersOnOneBase({
        event,
        base: Bases.Third,
        origins: [Bases.First, Bases.Third],
      }),
  },
  {
    name: "(k) a runner passed before (l) too many outs",
    seed: { ...loaded, outs: 2 },
    events: [
      strikeout("d1", {
        runners: {
          [Bases.Third]: out(PlateBases.HomePlate),
          [Bases.First]: reached(Bases.Third),
        },
      }),
    ],
    refusal: (event) =>
      new RunnerPassed({ event, origin: Bases.First, passed: Bases.Second }),
  },
  {
    name: "(l) too many outs before (n): a crossing with no order",
    seed: { outs: 2, bases: { [Bases.First]: "d5", [Bases.Third]: "d7" } },
    events: [
      strikeout("d1", {
        alongside: [caughtStealing(Bases.Second)],
        runners: { [Bases.Third]: home() },
      }),
    ],
    refusal: (event) => new TooManyOuts({ event, outs: 4 }),
  },
]

describe("ruling R1, item 2: each neighboring pair, the earlier one", () => {
  it.each(pairs.map((each) => [each.name, each] as const))("%s", (_, each) => {
    expectRefusal(each)
  })
})
