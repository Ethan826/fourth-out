// Two runners who both cross the plate cross in their order on the bases
// (coordinator ruling R8, F1; OBR rule 5.09(b)(9)). A stated order that
// has a trailing runner cross before a runner who began ahead of him is
// RunnerPassed, on any play with orders, third out or not. The controls
// cross in order, state no order, or put the runner ahead out at home.
// Codes: "H" a run that counts, "h" a crossing that does not, "X2" out
// at second.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import {
  BatterResult,
  PlayMark,
  ThirdOutKind,
} from "../../src/domain/plays.ts"
import { RunnerPassed } from "../../src/features/step.ts"
import { home, out, play } from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"
import { lastApplied, view } from "../support/step.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums

/** Runners on second and third, with the outs given. */
const cornersAhead = (outs: number) => ({
  outs,
  bases: { [Second]: "d6", [Third]: "d7" },
})

/**
 * A single with both runners across and the batter out at second, in the
 * orders given: the runner from second, the batter, the runner from third.
 */
const single = (second: number, batter: number, third: number) =>
  play(BatterResult.enums.Single, "d1", {
    runners: {
      [B]: out(Second, { order: batter }),
      [Second]: home(second),
      [Third]: home(third),
    },
  })

describe("a trailing runner who crosses first is refused", () => {
  it("two out: the reported play, the third out between", () => {
    expectRefusal({
      seed: cornersAhead(2),
      events: [single(1, 2, 3)],
      refusal: (event) =>
        new RunnerPassed({ event, origin: Second, passed: Third }),
    })
  })

  it("no out: the same shape on a play that leaves the half open", () => {
    expectRefusal({
      seed: cornersAhead(0),
      events: [single(1, 2, 3)],
      refusal: (event) =>
        new RunnerPassed({ event, origin: Second, passed: Third }),
    })
  })

  it("the batter crossing before a runner on an inside-the-park homer", () => {
    expectRefusal({
      seed: { bases: { [First]: "d5" } },
      events: [
        play(BatterResult.enums.HomeRun, "d1", {
          marks: [PlayMark.enums.InsideTheParkHomeRun],
          runners: { [B]: home(1), [First]: home(2) },
        }),
      ],
      refusal: (event) => new RunnerPassed({ event, origin: B, passed: First }),
    })
  })
})

describe("the runner ahead crossing first is accepted", () => {
  it("two out, the third out between: only the first run counts", () => {
    const applied = lastApplied(cornersAhead(2), single(3, 2, 1))
    expect(codesOf(applied)).toEqual({ [B]: "X2", [Second]: "h", [Third]: "H" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after)).toMatchObject({ inn: "B1", score: "1-0" })
  })

  it("two out, the third out last: both runs count", () => {
    const applied = lastApplied(cornersAhead(2), single(2, 3, 1))
    expect(codesOf(applied)).toEqual({ [B]: "X2", [Second]: "H", [Third]: "H" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after)).toMatchObject({ inn: "B1", score: "2-0" })
  })

  it("no out: both runs count and the half goes on", () => {
    const applied = lastApplied(cornersAhead(0), single(3, 2, 1))
    expect(codesOf(applied)).toEqual({ [B]: "X2", [Second]: "H", [Third]: "H" })
    expect(thirdOutOf(applied)).toEqual(Option.none())
    expect(view(applied.after)).toMatchObject({ out: 1, score: "2-0" })
  })

  it("the inside-the-park homer with the runner from first in first", () => {
    const applied = lastApplied(
      { bases: { [First]: "d5" } },
      play(BatterResult.enums.HomeRun, "d1", {
        marks: [PlayMark.enums.InsideTheParkHomeRun],
        runners: { [B]: home(2), [First]: home(1) },
      }),
    )
    expect(codesOf(applied)).toEqual({ [B]: "H", [First]: "H" })
    expect(view(applied.after).score).toBe("2-0")
  })

  it("two crossings with no orders on a play that leaves the half open", () => {
    const applied = lastApplied(
      cornersAhead(0),
      play(BatterResult.enums.Single, "d1", {
        runners: { [Second]: home(), [Third]: home() },
      }),
    )
    expect(codesOf(applied)).toEqual({ [B]: "1", [Second]: "H", [Third]: "H" })
    expect(view(applied.after)).toMatchObject({ out: 0, score: "2-0" })
  })

  it("the runner ahead out at home after the trailing runner crossed", () => {
    const applied = lastApplied(
      cornersAhead(0),
      play(BatterResult.enums.Single, "d1", {
        runners: {
          [Second]: home(1),
          [Third]: out(PlateBase.enums.HomePlate, { order: 2 }),
        },
      }),
    )
    expect(codesOf(applied)).toEqual({ [B]: "1", [Second]: "H", [Third]: "XH" })
    expect(view(applied.after)).toMatchObject({ out: 1, score: "1-0" })
  })
})
