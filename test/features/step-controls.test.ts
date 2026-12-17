// The controls of coordinator ruling R1, item 8: the signaled walk and
// catcher's interference, each marked and unmarked; a marked award with
// nothing stated; a marked live-ball walk stated short; each double-play
// mark with one, two and three outs, and the triple-play mark with two;
// and a runner play that makes the third out with a crossing, in both
// orders and with a repeated order. Codes: "1" to "3" safe there, "H" a
// run that counts, "h" a crossing that does not, "X2" out at second.
import { describe, expect, it } from "@effect/vitest"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import {
  BatterResult,
  PlayMark,
  ThirdOutKind,
} from "../../src/domain/plays.ts"
import { reachedAt } from "../../src/features/places.ts"
import {
  MarkInconsistentWithOuts,
  OutcomeConflictsWithAward,
  PlayOrderInvalid,
} from "../../src/features/step.ts"
import {
  ball,
  caughtStealing,
  home,
  onPitch,
  out,
  play,
  reached,
} from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"
import { lastApplied, view } from "../support/step.ts"

const R = BatterResult.enums
const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums
const onFirst = { bases: { [First]: "d5" } }

/** A play by D1 with the runner from first stated at third. */
const firstToThird = (
  result: BatterResult,
  marks: ReadonlyArray<PlayMark>,
) =>
  play(result, "d1", {
    marks: [...marks],
    runners: { [First]: reached(Third) },
  })

describe("a dead-ball award, marked and unmarked (task ruling 2)", () => {
  it.each([R.IntentionalWalkSignaled, R.CatchersInterference])(
    "%s.1-3 with the interference mark is applied",
    (result) => {
      const applied = lastApplied(
        onFirst,
        firstToThird(result, [PlayMark.enums.Interference]),
      )
      expect(codesOf(applied)).toEqual({ [B]: "1", [First]: "3" })
    },
  )

  it.each([R.IntentionalWalkSignaled, R.CatchersInterference])(
    "%s.1-3 unmarked is refused",
    (result) => {
      expectRefusal({
        seed: onFirst,
        events: [firstToThird(result, [])],
        refusal: (event) =>
          new OutcomeConflictsWithAward({
            event,
            origin: First,
            stated: reachedAt(Third),
            awarded: reachedAt(Second),
          }),
      })
    },
  )

  it("a marked award with nothing stated still gives the award", () => {
    const applied = lastApplied(
      onFirst,
      play(R.HitByPitch, "d1", { marks: [PlayMark.enums.Obstruction] }),
    )
    expect(codesOf(applied)).toEqual({ [B]: "1", [First]: "2" })
  })

  it("a marked live-ball walk stated short is refused", () => {
    expectRefusal({
      seed: onFirst,
      events: [
        play(R.Walk, "d1", {
          marks: [PlayMark.enums.Interference],
          runners: { [First]: reached(First) },
        }),
      ],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: First,
          stated: reachedAt(First),
          awarded: reachedAt(Second),
        }),
    })
  })
})

/** Plays with one, two and three outs, none ending a half. */
const withOuts = {
  1: { seed: {}, runners: {} },
  2: { seed: onFirst, runners: { [First]: out(Second) } },
  3: {
    seed: { bases: { [Second]: "d6", [Third]: "d7" } },
    runners: { [Second]: out(Third), [Third]: out(PlateBase.enums.HomePlate) },
  },
} as const

/** A fielded out by D1 with a mark and the outs given. */
const marked = (mark: PlayMark, outs: 1 | 2 | 3) =>
  play(R.FieldedOut, "d1", { marks: [mark], runners: withOuts[outs].runners })

describe("each double-play mark with one, two and three outs", () => {
  const doubles = [
    PlayMark.enums.DoublePlay,
    PlayMark.enums.GroundedIntoDoublePlay,
    PlayMark.enums.LinedIntoDoublePlay,
  ]

  it.each(doubles)("%s with one out: refused", (mark) => {
    expectRefusal({
      seed: withOuts[1].seed,
      events: [marked(mark, 1)],
      refusal: (event) =>
        new MarkInconsistentWithOuts({ event, mark, outs: 1 }),
    })
  })

  it.each(doubles)("%s with two and with three outs: applied", (mark) => {
    const two = lastApplied(withOuts[2].seed, marked(mark, 2))
    expect(view(two.after).out).toBe(2)
    const three = lastApplied(withOuts[3].seed, marked(mark, 3))
    expect(view(three.after)).toMatchObject({ inn: "B1", out: 0 })
  })

  it("the triple-play mark with two outs: refused", () => {
    const mark = PlayMark.enums.TriplePlay
    expectRefusal({
      seed: withOuts[2].seed,
      events: [marked(mark, 2)],
      refusal: (event) =>
        new MarkInconsistentWithOuts({ event, mark, outs: 2 }),
    })
  })
})

describe("an uncaught third strike (coordinator ruling R1, item 12)", () => {
  it("the batter safe at first is a runner, and forces the runner", () => {
    const applied = lastApplied(
      { outs: 2, bases: { [First]: "d5" } },
      play(R.Strikeout, "d1", {
        marks: [PlayMark.enums.ForceOut],
        runners: { [B]: reached(First), [First]: out(Second) },
      }),
    )
    expect(codesOf(applied)).toEqual({ [B]: "1", [First]: "X2" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(First, ThirdOutKind.enums.Force),
    )
  })
})

describe("a runner play that makes the third out with a crossing", () => {
  const seed = { outs: 2, bases: { [First]: "d5", [Third]: "d7" } }
  const steal = (crossing: number, tag: number) =>
    onPitch([caughtStealing(Second)], {
      [Third]: home(crossing),
      [First]: out(Second, { order: tag }),
    })

  it("the run before the tag counts: a time play", () => {
    const applied = lastApplied(seed, ball, steal(1, 2))
    expect(codesOf(applied)).toEqual({ [First]: "X2", [Third]: "H" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(First, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after)).toMatchObject({ inn: "B1", score: "1-0" })
  })

  it("the run after the tag does not count, and stays in the play", () => {
    const applied = lastApplied(seed, ball, steal(2, 1))
    expect(codesOf(applied)).toEqual({ [First]: "X2", [Third]: "h" })
    expect(view(applied.after)).toMatchObject({ inn: "B1", score: "0-0" })
  })

  it("a repeated order is PlayOrderInvalid", () => {
    expectRefusal({
      seed,
      events: [ball, steal(1, 1)],
      refusal: (event) =>
        new PlayOrderInvalid({ event, origins: [First, Third] }),
    })
  })
})
