// The refusals T05 adds (task rulings 6 and 7; coordinator ruling R1,
// items 1 and 2), one test each with every field, and the state the
// step was given shown unchanged. First the six refusals claim R6 names,
// through `step`, then PlayOrderInvalid on a repeat and on a gap, then
// the rest.
import { describe, it } from "@effect/vitest"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import {
  BalkAlongsideBatterPlay,
  BatterStillAtBat,
  ForceRemovedInvalid,
  MarkInconsistentWithOuts,
  PlayOrderInvalid,
  PlayOrderMissing,
} from "../../src/features/step.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import {
  balk,
  ball,
  between,
  home,
  otherAdvance,
  out,
  play,
  reached,
  strikeout,
  thrown,
} from "../support/plays.ts"
import { expectAttempt } from "../support/step-rows.ts"
import * as s9 from "../support/worked/section-13-9.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums
const inPlay = thrown(PitchOutcome.enums.InPlay)
const removed = { forceRemovedAtOut: true } as const

describe("claim R6: PlayOrderMissing on P0, M1 and M2 without order", () => {
  it("P0: the run from third and the tag at third", () => {
    const { ledger, events } = s9.attemptsWithoutOrder.P0
    expectAttempt(ledger, "6@A", events, (event) =>
      new PlayOrderMissing({ event, origins: [First, Third] }),
    )
  })

  it.each([
    ["M1", s9.attemptsWithoutOrder.M1WithoutOrder],
    ["M2", s9.attemptsWithoutOrder.M2WithoutOrder],
  ])("%s with its orders removed", (_, { ledger, events }) => {
    expectAttempt(ledger, "5@A", events, (event) =>
      new PlayOrderMissing({ event, origins: [B, First, Third] }),
    )
  })
})

describe("claim R6: ForceRemovedInvalid through the step", () => {
  it("on a runner from third who was not forced, out at home", () => {
    expectRefusal({
      seed: { outs: 1, bases: { [First]: "d5", [Third]: "d7" } },
      events: [
        play(BatterResult.enums.FieldedOut, "d1", {
          runners: { [Third]: out(PlateBase.enums.HomePlate, removed) },
        }),
      ],
      refusal: (event) => new ForceRemovedInvalid({ event, origin: Third }),
    })
  })

  it("on the batter's out at second", () => {
    expectRefusal({
      seed: {},
      events: [
        play(BatterResult.enums.Double, "d1", {
          runners: { [B]: out(Second, removed) },
        }),
      ],
      refusal: (event) => new ForceRemovedInvalid({ event, origin: B }),
    })
  })

  // Owner ruling R3, point A: on a strikeout the flag at first makes the
  // batter a runner (./step-strikeout-runner.test.ts), so the flag is
  // refused on a strikeout where it is on any result, beyond first.
  it("on the batter's out at second on a strikeout", () => {
    expectRefusal({
      seed: {},
      events: [strikeout("d1", { runners: { [B]: out(Second, removed) } })],
      refusal: (event) => new ForceRemovedInvalid({ event, origin: B }),
    })
  })

  it("on a runner play, where no runner is forced", () => {
    expectRefusal({
      seed: { bases: { [First]: "d5" } },
      events: [between([otherAdvance], { [First]: out(Second, removed) })],
      refusal: (event) => new ForceRemovedInvalid({ event, origin: First }),
    })
  })
})

/** P's single on prefix Y with the orders given. */
const tagPlay = (crossing: number, tag: number) =>
  play(BatterResult.enums.Single, "d5", {
    runners: {
      [Third]: home(crossing),
      [First]: out(Third, { order: tag }),
    },
  })

describe("PlayOrderInvalid (coordinator ruling R1, item 2)", () => {
  it("on a repeated order: both origins", () => {
    expectAttempt(s9.prefixY, "6@A", [inPlay, tagPlay(1, 1)], (event) =>
      new PlayOrderInvalid({ event, origins: [First, Third] }),
    )
  })

  it("on a gap: the order above the number of outs and crossings", () => {
    expectAttempt(s9.prefixY, "6@A", [inPlay, tagPlay(1, 3)], (event) =>
      new PlayOrderInvalid({ event, origins: [First] }),
    )
  })
})

describe("the other refusals T05 adds", () => {
  it("BalkAlongsideBatterPlay (task ruling 7)", () => {
    expectRefusal({
      seed: { bases: { [First]: "d5" } },
      events: [ball, ball, ball, ball, play(BatterResult.enums.Walk, "d1", {
        alongside: [balk],
      })],
      refusal: (event) => new BalkAlongsideBatterPlay({ event }),
    })
  })

  it("BatterStillAtBat: a stated batter on a foul-fly error", () => {
    expectRefusal({
      seed: {},
      events: [
        play(BatterResult.enums.FoulFlyError, "d1", {
          runners: { [B]: reached(First) },
        }),
      ],
      refusal: (event) => new BatterStillAtBat({ event }),
    })
  })

  it("MarkInconsistentWithOuts: a double play with one out", () => {
    expectRefusal({
      seed: {},
      events: [
        play(BatterResult.enums.FieldedOut, "d1", {
          marks: [PlayMark.enums.DoublePlay],
        }),
      ],
      refusal: (event) =>
        new MarkInconsistentWithOuts({
          event,
          mark: PlayMark.enums.DoublePlay,
          outs: 1,
        }),
    })
  })

  it.each([
    [PlayMark.enums.ForceOut, PlayMark.enums.TriplePlay],
    [PlayMark.enums.DoublePlay, PlayMark.enums.ForceOut],
  ])(
    "MarkInconsistentWithOuts: first in written order for %s and %s",
    (first, second) => {
      expectRefusal({
        seed: {},
        events: [
          play(BatterResult.enums.FieldedOut, "d1", {
            marks: [first, second],
          }),
        ],
        refusal: (event) =>
          new MarkInconsistentWithOuts({
            event,
            mark: PlayMark.enums.ForceOut,
            outs: 1,
          }),
      })
    },
  )

  it("MarkInconsistentWithOuts: a force mark with no force", () => {
    expectRefusal({
      seed: {},
      events: [
        play(BatterResult.enums.FieldedOut, "d1", {
          marks: [PlayMark.enums.ForceOut],
        }),
      ],
      refusal: (event) =>
        new MarkInconsistentWithOuts({
          event,
          mark: PlayMark.enums.ForceOut,
          outs: 1,
        }),
    })
  })
})
