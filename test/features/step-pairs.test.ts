// The task's pairs that must differ, with the caught-fly and strikeout
// rows replaced by coordinator ruling R1, item 7. Codes: "1" to "3" safe
// there, "H" a run that counts, "h" a crossing that does not, "X1" to
// "XH" out there.
import { describe, expect, it } from "@effect/vitest"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { Team } from "../../src/domain/game.ts"
import {
  BatterResult,
  PlayMark,
  ThirdOutKind,
} from "../../src/domain/plays.ts"
import { crossed, reachedAt } from "../../src/features/places.ts"
import {
  MarkInconsistentWithOuts,
  OutcomeConflictsWithAward,
} from "../../src/features/step.ts"
import {
  ball,
  foul,
  home,
  out,
  play,
  reached,
  strike,
  strikeout,
} from "../support/plays.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { lastApplied, played, view } from "../support/step.ts"

const R = BatterResult.enums
const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums
const onFirst = { bases: { [First]: "d5" } }

describe("ruling 2: a mark of interference or obstruction", () => {
  const groundRule = (marked: boolean) =>
    play(R.GroundRuleDouble, "d1", {
      marks: marked ? [PlayMark.enums.Interference] : [],
      runners: { [First]: home() },
    })

  it("DGR.1-H with the interference mark is applied, the run in", () => {
    const applied = lastApplied(onFirst, groundRule(true))
    expect(codesOf(applied)).toEqual({ [B]: "2", [First]: "H" })
    expect(view(applied.after).score).toBe("1-0")
  })

  it("DGR.1-H without it is refused", () => {
    expectRefusal({
      seed: onFirst,
      events: [groundRule(false)],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: First,
          stated: crossed,
          awarded: reachedAt(Third),
        }),
    })
  })

  const hitBy = (marked: boolean) =>
    play(R.HitByPitch, "d1", {
      marks: marked ? [PlayMark.enums.Obstruction] : [],
      runners: { [First]: reached(Third) },
    })

  it("HP.1-3 with the obstruction mark is applied", () => {
    const applied = lastApplied(onFirst, hitBy(true))
    expect(codesOf(applied)).toEqual({ [B]: "1", [First]: "3" })
  })

  it("HP.1-3 without it is refused", () => {
    expectRefusal({
      seed: onFirst,
      events: [hitBy(false)],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: First,
          stated: reachedAt(Third),
          awarded: reachedAt(Second),
        }),
    })
  })
})

// A batter who scores past a runner held at third passes him (OBR rule
// 5.09(b)(9)), which RunnerPassed refuses with or without the mark, so
// the batter is held at second here.
describe("an award is exact, a default is not (task ruling 3)", () => {
  const homeRun = (marked: boolean) =>
    play(R.HomeRun, "d1", {
      marks: marked ? [PlayMark.enums.InsideTheParkHomeRun] : [],
      runners: { [B]: reached(Second), [First]: reached(Third) },
    })

  it("an inside-the-park home run, the runner from first held at third", () => {
    const applied = lastApplied(onFirst, homeRun(true))
    expect(codesOf(applied)).toEqual({ [B]: "2", [First]: "3" })
    expect(view(applied.after)).toMatchObject({ bases: "- d1 d5" })
  })

  it("an unstated runner scores by default on it", () => {
    const applied = lastApplied(
      onFirst,
      play(R.HomeRun, "d1", { marks: [PlayMark.enums.InsideTheParkHomeRun] }),
    )
    expect(codesOf(applied)).toEqual({ [B]: "H", [First]: "H" })
  })

  it("the same play with no insideTheParkHomeRun mark is refused", () => {
    expectRefusal({
      seed: onFirst,
      events: [homeRun(false)],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: B,
          stated: reachedAt(Second),
          awarded: crossed,
        }),
    })
  })
})

describe("ruling 1: a foul-fly error keeps the batter at the plate", () => {
  const toOneTwo = [ball, strike, strike, foul]

  it("an error at 1-2, then a strike: his strikeout is applied", () => {
    const error = play(R.FoulFlyError, "d1", { fielders: [] })
    const afterError = played({}, ...toOneTwo, error)
    expect(view(afterError)).toMatchObject({ due: "d1", count: "1-2" })
    const afterStrike = played({}, ...toOneTwo, error, strike)
    expect(view(afterStrike).count).toBe("1-3")
    const done = played({}, ...toOneTwo, error, strike, strikeout("d1"))
    expect(view(done)).toMatchObject({ out: 1, due: "d2", count: "0-0" })
  })

  it("a fielded out in its place: a new batter at 0-0", () => {
    const state = played({}, ...toOneTwo, play(R.FieldedOut, "d1"))
    expect(view(state)).toMatchObject({ out: 1, due: "d2", count: "0-0" })
  })
})

/** D4's double play on one out, D3 on first and D1 on third. */
const doublePlay = (runners: object) =>
  play(R.FieldedOut, "d4", {
    marks: [PlayMark.enums.ForceOut, PlayMark.enums.DoublePlay],
    runners,
  })

const prefixX = {
  outs: 1,
  bases: { [First]: "d3", [Third]: "d1" },
  due: { [Team.enums.VisitingTeam]: 4 },
}

describe("the batter's out removes the force (ruling R1, item 7)", () => {
  it("M1's order with the forceOut mark: refused", () => {
    expectRefusal({
      seed: prefixX,
      events: [
        doublePlay({
          [B]: out(First, { order: 1 }),
          [Third]: home(2),
          [First]: out(Second, { order: 3 }),
        }),
      ],
      refusal: (event) =>
        new MarkInconsistentWithOuts({
          event,
          mark: PlayMark.enums.ForceOut,
          outs: 2,
        }),
    })
  })

  it("M2's order with the forceOut mark: the force is the second out", () => {
    const applied = lastApplied(
      prefixX,
      doublePlay({
        [First]: out(Second, { order: 1 }),
        [Third]: home(2),
        [B]: out(First, { order: 3 }),
      }),
    )
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.BatterBeforeFirst),
    )
  })
})

/** The runner from first out at second, then the batter out at first. */
const forcedThenBatter = (result: typeof R.FieldedOut | typeof R.Strikeout) =>
  play(result, "d1", {
    marks: [PlayMark.enums.ForceOut],
    runners: {
      [First]: out(Second, { order: 1 }),
      [B]: out(First, { order: 2 }),
    },
  })

describe("no force and no batter-runner on a strikeout (R1, item 7)", () => {
  const seed = { outs: 1, bases: { [First]: "d5" } }

  it("a fielded out: the out at second is a force", () => {
    const applied = lastApplied(seed, forcedThenBatter(R.FieldedOut))
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.BatterBeforeFirst),
    )
  })

  it("a strikeout: no runner is forced, so the mark is refused", () => {
    expectRefusal({
      seed,
      events: [forcedThenBatter(R.Strikeout)],
      refusal: (event) =>
        new MarkInconsistentWithOuts({
          event,
          mark: PlayMark.enums.ForceOut,
          outs: 2,
        }),
    })
  })
})
