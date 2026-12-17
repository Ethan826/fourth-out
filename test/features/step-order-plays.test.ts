// The order of checks in the part T05 adds (task rulings 4 and 7;
// coordinator ruling R1, item 2): for each neighboring pair, one event
// that breaks both gives the earlier refusal. (c) is a balk alongside,
// then a stated batter on a foul-fly error, then (d) the asserted
// batter; between (f) the count and (h) the runner checks comes a
// strikeout's batter who may not run (owner ruling R3, point B); after
// (l) too many outs come (m) a removed force, (n) a missing order, (o)
// an invalid order, then two crossings out of the order of the bases
// (coordinator ruling R8, F1), and (p) a mark. The earlier pairs are in
// ./step-order.test.ts.
import { describe, it } from "@effect/vitest"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import {
  BalkAlongsideBatterPlay,
  BatterMayNotRun,
  BatterStillAtBat,
  ForceRemovedInvalid,
  PlayOrderInvalid,
  PlayOrderMissing,
  RunnerPassed,
  StrikeoutWithoutThreeStrikes,
  TooManyOuts,
} from "../../src/features/step.ts"
import { expectRefusal, type Case } from "../support/refusal-cases.ts"
import {
  balk,
  ball,
  caughtStealing,
  home,
  out,
  play,
  reached,
  strike,
  strikeout,
} from "../support/plays.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums
const removed = { forceRemovedAtOut: true } as const

/** A foul-fly error with the batter stated on first. */
const foulFlyError = (batter: string, more: object = {}) =>
  play(BatterResult.enums.FoulFlyError, batter, {
    runners: { [B]: reached(First) },
    ...more,
  })

const pairs: ReadonlyArray<Case> = [
  {
    name: "(c) a balk alongside before (c) a stated batter on the error",
    seed: { bases: { [First]: "d5" } },
    events: [foulFlyError("d1", { alongside: [balk] })],
    refusal: (event) => new BalkAlongsideBatterPlay({ event }),
  },
  {
    name: "(c) a stated batter on the error before (d), another batter",
    seed: {},
    events: [foulFlyError("d2")],
    refusal: (event) => new BatterStillAtBat({ event }),
  },
  {
    name: "(f) the count before a batter who may not run",
    seed: { outs: 1, bases: { [First]: "d5" } },
    events: [
      ball,
      strike,
      strikeout("d1", {
        runners: { [B]: reached(First), [First]: reached(Second) },
      }),
    ],
    refusal: (event) =>
      new StrikeoutWithoutThreeStrikes({
        event,
        count: { balls: 1, strikes: 1 },
      }),
  },
  {
    name: "a batter who may not run before (h) an empty base named",
    seed: { outs: 1, bases: { [First]: "d5" } },
    events: [
      strikeout("d1", {
        runners: { [B]: reached(First), [Second]: reached(Third) },
      }),
    ],
    refusal: (event) => new BatterMayNotRun({ event }),
  },
  {
    name: "(l) too many outs before (m) a removed force on a strikeout",
    seed: { outs: 2, bases: { [First]: "d5" } },
    events: [
      strikeout("d1", {
        alongside: [caughtStealing(Second)],
        runners: { [B]: out(Second, removed) },
      }),
    ],
    refusal: (event) => new TooManyOuts({ event, outs: 4 }),
  },
  {
    name: "(m) a removed force before (n) a crossing with no order",
    seed: { outs: 2, bases: { [Third]: "d7" } },
    events: [
      strikeout("d1", {
        runners: { [B]: out(Second, removed), [Third]: home() },
      }),
    ],
    refusal: (event) => new ForceRemovedInvalid({ event, origin: B }),
  },
  {
    name: "(n) a missing order before (o) a repeated one",
    seed: { bases: { [First]: "d5", [Third]: "d7" } },
    events: [
      play(BatterResult.enums.FieldedOut, "d1", {
        runners: {
          [First]: out(Second, { order: 1 }),
          [Third]: home(1),
        },
      }),
    ],
    refusal: (event) => new PlayOrderMissing({ event, origins: [B] }),
  },
  {
    name: "(o) an order above the count before (p) a double play mark",
    seed: {},
    events: [
      play(BatterResult.enums.FieldedOut, "d1", {
        marks: [PlayMark.enums.DoublePlay],
        runners: { [B]: out(First, { order: 2 }) },
      }),
    ],
    refusal: (event) => new PlayOrderInvalid({ event, origins: [B] }),
  },
  {
    name: "(o) an order above the count before a crossing out of order",
    seed: { bases: { [Second]: "d6", [Third]: "d7" } },
    events: [
      play(BatterResult.enums.Single, "d1", {
        runners: { [Second]: home(1), [Third]: home(3) },
      }),
    ],
    refusal: (event) => new PlayOrderInvalid({ event, origins: [Third] }),
  },
  {
    name: "a crossing out of order before (p) a double play mark",
    seed: { bases: { [Second]: "d6", [Third]: "d7" } },
    events: [
      play(BatterResult.enums.FieldedOut, "d1", {
        marks: [PlayMark.enums.DoublePlay],
        runners: {
          [B]: out(First, { order: 2 }),
          [Second]: home(1),
          [Third]: home(3),
        },
      }),
    ],
    refusal: (event) =>
      new RunnerPassed({ event, origin: Second, passed: Third }),
  },
]

describe("task ruling 4: each neighboring pair T05 adds", () => {
  it.each(pairs.map((each) => [each.name, each] as const))("%s", (_, each) => {
    expectRefusal(each)
  })
})
