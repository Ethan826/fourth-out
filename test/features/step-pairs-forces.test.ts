// More of the task's pairs (coordinator ruling R1, item 7): a double
// play with no crossing and no order beside the same with a runner home;
// a triple play whose kind is the same in all six orders beside one
// whose kind is open; and a force removed by a trailing runner who is
// not the batter. Codes: "H" a run that counts, "h" a crossing that does
// not.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { Team } from "../../src/domain/game.ts"
import {
  BatterResult,
  PlayMark,
  ThirdOutKind,
} from "../../src/domain/plays.ts"
import { PlayOrderMissing } from "../../src/features/step.ts"
import { out, home, play } from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"
import { lastApplied, view } from "../support/step.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums

/** Prefix X: one out, D3 on first, D1 on third, D4 at the plate. */
const prefixX = {
  outs: 1,
  bases: { [First]: "d3", [Third]: "d1" },
  due: { [Team.enums.VisitingTeam]: 4 },
}

describe("only a crossing needs an order", () => {
  const unordered = (runners: object) =>
    play(BatterResult.enums.FieldedOut, "d4", {
      marks: [PlayMark.enums.DoublePlay],
      runners,
    })

  it("a double play with no crossing and no order is applied", () => {
    const applied = lastApplied(
      prefixX,
      unordered({ [B]: out(First), [First]: out(Second) }),
    )
    expect(thirdOutOf(applied)).toEqual(thirdOut())
  })

  it("the same with the runner from third home is PlayOrderMissing", () => {
    expectRefusal({
      seed: prefixX,
      events: [
        unordered({ [B]: out(First), [First]: out(Second), [Third]: home() }),
      ],
      refusal: (event) =>
        new PlayOrderMissing({ event, origins: [B, First, Third] }),
    })
  })
})

describe("a triple play's kind, the same in every order or open", () => {
  const triple = (removed: boolean) =>
    play(BatterResult.enums.FieldedOut, "d1", {
      marks: [PlayMark.enums.TriplePlay],
      runners: {
        [B]: out(First, removed ? { forceRemovedAtOut: true } : {}),
        [Second]: out(Third),
        [Third]: out(PlateBase.enums.HomePlate),
      },
    })
  const seed = { bases: { [Second]: "d6", [Third]: "d7" } }

  it("with the batter's touch of first, every order gives timePlay", () => {
    const applied = lastApplied(seed, triple(true))
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(undefined, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after)).toMatchObject({ inn: "B1", out: 0 })
  })

  it("without it the kind is open, and the runner is none", () => {
    const applied = lastApplied(seed, triple(false))
    expect(thirdOutOf(applied)).toEqual(thirdOut())
    const origin = Option.flatMap(thirdOutOf(applied), (each) => each.origin)
    expect(origin).toEqual(Option.none())
  })
})

describe("a force removed by a trailing runner (R1, item 7)", () => {
  const loaded = {
    outs: 1,
    bases: { [First]: "d5", [Second]: "d6", [Third]: "d7" },
  }
  const choice = (trailing: number, leading: number) =>
    play(BatterResult.enums.FieldersChoice, "d1", {
      runners: {
        [First]: out(Second, { order: trailing }),
        [Second]: out(Third, { order: leading }),
        [Third]: home(2),
      },
    })

  it("the trailing runner out first: a time play, the run counts", () => {
    const applied = lastApplied(loaded, choice(1, 3))
    expect(codesOf(applied)).toEqual({
      [B]: "1",
      [First]: "X2",
      [Second]: "X3",
      [Third]: "H",
    })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(Second, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after).score).toBe("1-0")
  })

  it("the trailing runner out last: a force, the run does not count", () => {
    const applied = lastApplied(loaded, choice(3, 1))
    expect(codesOf(applied)[Third]).toBe("h")
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(First, ThirdOutKind.enums.Force),
    )
    expect(view(applied.after).score).toBe("0-0")
  })
})
