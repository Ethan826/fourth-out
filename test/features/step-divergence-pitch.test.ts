// A pitch marked as going on after a missed count (T06g ruling 3; OBR
// rule 8.02(c)): only after ball four or strike three, it sets the count
// to the umpire's and the pending result to open, then counts as a pitch
// on that count, its third-strike eligibility read from it. With a ball
// in play or a hit batter pending the refusal stands, and a mark while
// the plate appearance is open is `DivergenceNotNeeded`.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import {
  DivergenceNotNeeded,
  PitchAfterPlateAppearanceEnded,
} from "../../src/features/step.ts"
import {
  boxFourLedger, continued, entry, kinds, listed, markedStrikeout, pitches,
} from "../support/divergence.ts"
import { observed, reached, strikeout, walk } from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { played, view } from "../support/step.ts"

/** Seven pitches that end in ball four with two strikes: 4-2. */
const sequence = pitches("BSBBCFB")

/** A strikeout of d1 on which he reaches first. */
const droppedThirdStrike = strikeout("d1", {
  runners: { [RunnerOrigin.enums.Batter]: reached(Base.enums.First) },
})

describe("a pitch marked missedCountContinued after ball four", () => {
  it("B from 3-2, then a walk: applied, and listed with 8.02(c)", () => {
    const events = [...sequence, continued("B", 3, 2), walk("d1")]
    expect(view(played({}, ...events)))
      .toMatchObject({ bases: "d1 - -", due: "d2" })
    expect(listed(boxFourLedger(...events))).toEqual([
      entry("9@A#0", kinds.MissedCountContinued, "8.02(c)"),
    ])
  })

  it("the eighth pitch unmarked: PitchAfterPlateAppearanceEnded", () => {
    expectRefusal({
      seed: {},
      events: [...sequence, ...pitches("B")],
      refusal: (event) => new PitchAfterPlateAppearanceEnded({
        event, pending: PendingResult.enums.FourthBall,
      }),
    })
  })

  it("F from 3-2: open at 3-2, and a further B and a walk apply", () => {
    const fouled = played({}, ...sequence, continued("F", 3, 2))
    expect(view(fouled)).toMatchObject({ count: "3-2", due: "d1" })
    expect(fouled.plateAppearance.pending).toBe(PendingResult.enums.Open)
    const walked = played({}, ...sequence, continued("F", 3, 2),
      ...pitches("B"), walk("d1"))
    expect(view(walked)).toMatchObject({ bases: "d1 - -", due: "d2" })
  })

  it("S from the umpire's 3-2 is a third strike the batter may run on", () => {
    const struck = played({}, ...pitches("BBBB"), continued("S", 3, 2))
    expect(struck.plateAppearance.pending)
      .toBe(PendingResult.enums.ThirdStrike)
    expect(struck.plateAppearance.mayRunOnThirdStrike)
      .toEqual(Option.some(true))
  })
})

describe("a pitch marked missedCountContinued after strike three", () => {
  it("the umpire's 1-2, then S with first open: eligibility from it", () => {
    const events = [...pitches("CCC"), continued("B", 1, 2), ...pitches("S")]
    const struck = played({}, ...events)
    expect(view(struck)).toMatchObject({ count: "2-3" })
    expect(struck.plateAppearance.mayRunOnThirdStrike)
      .toEqual(Option.some(true))
    expect(view(played({}, ...events, droppedThirdStrike)))
      .toMatchObject({ bases: "d1 - -", out: 0, due: "d2" })
  })

  it("CC, a foul tip, then a no-pitch from 0-2: open, eligibility cleared", () => {
    const events = [...pitches("CCT"), continued("N", 0, 2)]
    const reset = played({}, ...events)
    expect(reset.plateAppearance.pending).toBe(PendingResult.enums.Open)
    expect(view(reset)).toMatchObject({ count: "0-2" })
    expect(reset.plateAppearance.mayRunOnThirdStrike).toEqual(Option.none())
    const reachedFirst = markedStrikeout("d1", kinds.MissedCountStrikeout, {
      runners: droppedThirdStrike.runners,
    })
    expect(view(played({}, ...events, reachedFirst)))
      .toMatchObject({ bases: "d1 - -", out: 0, due: "d2" })
  })
})

describe("a mark where no count was missed", () => {
  it("with a ball in play pending: PitchAfterPlateAppearanceEnded", () => {
    expectRefusal({
      seed: {},
      events: [...pitches("X"), continued("B", 1, 0)],
      refusal: (event) => new PitchAfterPlateAppearanceEnded({
        event, pending: PendingResult.enums.BallInPlay,
      }),
    })
  })

  it("with a hit batter pending: PitchAfterPlateAppearanceEnded", () => {
    expectRefusal({
      seed: {},
      events: [...pitches("H"), continued("B", 1, 0)],
      refusal: (event) => new PitchAfterPlateAppearanceEnded({
        event, pending: PendingResult.enums.PitchHitBatter,
      }),
    })
  })

  it("while the plate appearance is open: DivergenceNotNeeded", () => {
    expectRefusal({
      seed: {},
      events: [...pitches("B"), continued("B", 1, 0)],
      refusal: (event) => new DivergenceNotNeeded({
        event, kind: kinds.MissedCountContinued,
      }),
    })
  })

  it("an observed count after ball four stays refused", () => {
    expectRefusal({
      seed: {},
      events: [...pitches("BBBB"), observed(3, 2)],
      refusal: (event) => new PitchAfterPlateAppearanceEnded({
        event, pending: PendingResult.enums.FourthBall,
      }),
    })
  })
})
