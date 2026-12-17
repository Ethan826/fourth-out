// A strikeout's batter as a runner (owner ruling R3). A: he became a
// runner when his stated outcome is safe, home, an out beyond first, or
// an out at first with `forceRemovedAtOut`, and his out is then classed
// as on any other result (OBR rule 5.08(a)). B: he may become one only
// when the third strike left first base unoccupied, or occupied with two
// out (OBR rule 5.05(a)(2)), judged when the recorded third strike was
// thrown, or else on the state before the play; never on a foul bunt or
// a foul tip (OBR rule 5.09(a)(4)), nor on an automatic strike, which
// throws no pitch to go uncaught (coordinator ruling R6, F2). C: an out
// at first with no flag is accepted on any bases and outs. Codes: "H" a
// run that counts, "h" a crossing that does not.
import { describe, expect, it } from "@effect/vitest"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { ThirdOutKind } from "../../src/domain/plays.ts"
import { BatterMayNotRun } from "../../src/features/step.ts"
import type { EncodedOutcome } from "../support/encoded.ts"
import {
  between,
  home,
  onPitch,
  out,
  passedBall,
  pickoff,
  reached,
  strike,
  strikeout,
  thrown,
} from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"
import { lastApplied, view } from "../support/step.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums
const removed = { forceRemovedAtOut: true } as const

/** Three called strikes, recorded. */
const threeStrikes = [strike, strike, strike]

/** A strikeout of D1 with the batter's outcome, and others given. */
const struckOut = (batter: EncodedOutcome, others: object = {}) =>
  strikeout("d1", { runners: { [B]: batter, ...others } })

describe("A: a strikeout's batter who became a runner", () => {
  const seed = { outs: 2, bases: { [Third]: "d7" } }
  const scoring = (batter: EncodedOutcome) =>
    struckOut(batter, { [Third]: home(1) })

  it("out at second after the run: a time play, the run counts", () => {
    const applied = lastApplied(seed, scoring(out(Second, { order: 2 })))
    expect(codesOf(applied)).toEqual({ [B]: "X2", [Third]: "H" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after)).toMatchObject({ inn: "B1", score: "1-0" })
  })

  it("out at first with the flag: a time play, the run counts", () => {
    const batter = out(First, { order: 2, ...removed })
    const applied = lastApplied(seed, scoring(batter))
    expect(codesOf(applied)).toEqual({ [B]: "X1", [Third]: "H" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.TimePlay),
    )
    expect(view(applied.after).score).toBe("1-0")
  })

  it("out at first without the flag: before first, no run", () => {
    const applied = lastApplied(seed, scoring(out(First, { order: 2 })))
    expect(codesOf(applied)).toEqual({ [B]: "X1", [Third]: "h" })
    expect(thirdOutOf(applied)).toEqual(
      thirdOut(B, ThirdOutKind.enums.BatterBeforeFirst),
    )
    expect(view(applied.after).score).toBe("0-0")
  })
})

describe("B: when he may run, accepted", () => {
  it.each([0, 1, 2])("first empty with %i out", (outs) => {
    const applied = lastApplied({ outs }, struckOut(reached(First)))
    expect(view(applied.after)).toMatchObject({ out: outs, bases: "d1 - -" })
  })

  it("first occupied with two out", () => {
    const applied = lastApplied(
      { outs: 2, bases: { [First]: "d5" } },
      struckOut(reached(First), { [First]: reached(Second) }),
    )
    expect(view(applied.after)).toMatchObject({ out: 2, bases: "d1 d5 -" })
  })
})

/** The outcomes that say a strikeout's batter became a runner. */
const asRunner: ReadonlyArray<readonly [string, EncodedOutcome]> = [
  ["safe at first", reached(First)],
  ["across the plate", home()],
  ["out at second", out(Second)],
  ["out at first with the flag", out(First, removed)],
]

describe("B: first occupied with fewer than two out, refused", () => {
  const cases = [0, 1].flatMap((outs) =>
    asRunner.map(([name, batter]) => [outs, name, batter] as const),
  )

  it.each(cases)("%i out, %s", (outs, _, batter) => {
    expectRefusal({
      seed: { outs, bases: { [First]: "d5" } },
      events: [struckOut(batter)],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })
})

describe("B: judged when the recorded third strike was thrown", () => {
  const advanced = onPitch([passedBall], { [First]: reached(Second) })
  const safe = struckOut(reached(First))

  it("one out, first occupied at the pitch, then a passed ball", () => {
    expectRefusal({
      seed: { outs: 1, bases: { [First]: "d5" } },
      events: [...threeStrikes, advanced, safe],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })

  it("one out, first empty at the pitch, then a passed ball", () => {
    const applied = lastApplied(
      { outs: 1, bases: { [Second]: "d6" } },
      ...threeStrikes,
      onPitch([passedBall], { [Second]: reached(Third) }),
      safe,
    )
    expect(view(applied.after)).toMatchObject({ out: 1, bases: "d1 - d6" })
  })

  it("two out, first occupied at the pitch, then a passed ball", () => {
    const applied = lastApplied(
      { outs: 2, bases: { [First]: "d5" } },
      ...threeStrikes,
      advanced,
      safe,
    )
    expect(view(applied.after)).toMatchObject({ out: 2, bases: "d1 d5 -" })
  })

  it("one out at the pitch, a second out after it: still refused", () => {
    expectRefusal({
      seed: { outs: 1, bases: { [First]: "d5", [Second]: "d6" } },
      events: [
        ...threeStrikes,
        between([pickoff(Second)]),
        struckOut(reached(First), { [First]: reached(Second) }),
      ],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })
})

describe("B: with no recorded third strike, the state before the play", () => {
  it("one out, first occupied: refused", () => {
    expectRefusal({
      seed: { outs: 1, bases: { [First]: "d5" } },
      events: [struckOut(reached(First), { [First]: reached(Second) })],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })

  it("an unknown pitch at one out, then a second out: accepted", () => {
    const applied = lastApplied(
      { outs: 1, bases: { [First]: "d5", [Second]: "d6" } },
      thrown(PitchOutcome.enums.Unknown),
      between([pickoff(Second)]),
      struckOut(reached(First), { [First]: reached(Second) }),
    )
    expect(view(applied.after)).toMatchObject({ out: 2, bases: "d1 d5 -" })
  })
})

describe("B: a foul bunt, a foul tip or an automatic strike", () => {
  const lastPitches: ReadonlyArray<readonly [string, EncodedGameEvent]> = [
    ["a foul bunt", thrown(PitchOutcome.enums.FoulBunt)],
    ["a foul tip", thrown(PitchOutcome.enums.FoulTip)],
    ["a foul tip on a bunt", thrown(PitchOutcome.enums.FoulTipOnBunt)],
    ["an automatic strike", thrown(PitchOutcome.enums.AutomaticStrike)],
  ]

  it("an automatic strike, first empty, nothing stated: accepted", () => {
    const last = thrown(PitchOutcome.enums.AutomaticStrike)
    const applied = lastApplied({}, strike, strike, last, strikeout("d1"))
    expect(codesOf(applied)[B]).toBe("X1")
    expect(view(applied.after)).toMatchObject({ out: 1, bases: "- - -" })
  })

  it.each(lastPitches)("%s, first empty: refused", (_, last) => {
    expectRefusal({
      seed: {},
      events: [strike, strike, last, struckOut(reached(First))],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })

  it.each([PitchOutcome.enums.SwingingStrike, PitchOutcome.enums.CalledStrike])(
    "a third strike %s, first empty: accepted",
    (outcome) => {
      const safe = struckOut(reached(First))
      const applied = lastApplied({}, strike, strike, thrown(outcome), safe)
      expect(view(applied.after)).toMatchObject({ out: 0, bases: "d1 - -" })
    },
  )
})

describe("C: out at first with no flag, on any bases and outs", () => {
  const loaded = { [First]: "d5", [Second]: "d6", [Third]: "d7" }

  it.each([0, 1])("bases loaded, %i out", (outs) => {
    const applied = lastApplied(
      { outs, bases: loaded },
      ...threeStrikes,
      struckOut(out(First)),
    )
    expect(codesOf(applied)[B]).toBe("X1")
    expect(view(applied.after)).toMatchObject({
      out: outs + 1,
      bases: "d5 d6 d7",
    })
  })

  it("out at home plate makes him a runner: refused on first occupied", () => {
    expectRefusal({
      seed: { bases: loaded },
      events: [struckOut(out(PlateBase.enums.HomePlate))],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })
})
