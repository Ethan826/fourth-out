// A walk or strikeout marked as standing on a missed count (T06g rulings
// 3 and 5; OBR rule 8.02(c)): applied only where the count check would
// refuse it with the refusal the mark answers, listed by the replay, and
// refused with `DivergenceNotNeeded` where nothing diverges. A mark never
// hides another refusal, before the count check or after it.
import { describe, expect, it } from "@effect/vitest"
import { Base } from "../../src/domain/bases.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { reachedAt } from "../../src/features/places.ts"
import {
  DivergenceNotNeeded,
  OutcomeConflictsWithAward,
  StrikeoutWithoutThreeStrikes,
  WalkWithoutFourBalls,
} from "../../src/features/step.ts"
import {
  boxFourLedger, entry, kinds, listed, markedStrikeout, markedWalk, pitches,
} from "../support/divergence.ts"
import { batterPlay } from "../support/encoded.ts"
import { reached, strikeout, walk } from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { played, view } from "../support/step.ts"

/** Pitches that leave the count at 3-2. */
const fullCount = pitches("BCBBC")

/** Pitches that leave the count at 2-2. */
const twoAndTwo = pitches("BBCC")

describe("a walk marked missedCountWalk", () => {
  it("on 3-2: applied, the batter at first, and listed with 8.02(c)", () => {
    expect(view(played({}, ...fullCount, markedWalk("d1"))))
      .toMatchObject({ bases: "d1 - -", out: 0, due: "d2", count: "0-0" })
    expect(listed(boxFourLedger(...fullCount, markedWalk("d1")))).toEqual([
      entry("7@A#0", kinds.MissedCountWalk, "8.02(c)"),
    ])
  })

  it("on 3-2 unmarked: WalkWithoutFourBalls", () => {
    expectRefusal({
      seed: {},
      events: [...fullCount, walk("d1")],
      refusal: (event) =>
        new WalkWithoutFourBalls({ event, count: { balls: 3, strikes: 2 } }),
    })
  })

  it("a pitched intentional walk on 3-1: applied", () => {
    const intentional = batterPlay(BatterResult.enums.IntentionalWalk, "d1", {
      divergence: kinds.MissedCountWalk,
    })
    expect(view(played({}, ...pitches("BBCB"), intentional)))
      .toMatchObject({ bases: "d1 - -", due: "d2" })
  })

  it("on four balls: DivergenceNotNeeded", () => {
    expectRefusal({
      seed: {},
      events: [...pitches("BBBB"), markedWalk("d1")],
      refusal: (event) =>
        new DivergenceNotNeeded({ event, kind: kinds.MissedCountWalk }),
    })
  })

  it("with no pitch recorded: DivergenceNotNeeded", () => {
    expectRefusal({
      seed: {},
      events: [markedWalk("d1")],
      refusal: (event) =>
        new DivergenceNotNeeded({ event, kind: kinds.MissedCountWalk }),
    })
  })

  it("with a runner outcome the award refuses: that refusal", () => {
    const runners = { [Base.enums.First]: reached(Base.enums.First) }
    expectRefusal({
      seed: { bases: { [Base.enums.First]: "d5" } },
      events: [...fullCount, markedWalk("d1", kinds.MissedCountWalk, {
        runners,
      })],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: Base.enums.First,
          stated: reachedAt(Base.enums.First),
          awarded: reachedAt(Base.enums.Second),
        }),
    })
  })
})

describe("a strikeout marked missedCountStrikeout", () => {
  it("on 2-2: applied, the batter out, and listed with 8.02(c)", () => {
    expect(view(played({}, ...twoAndTwo, markedStrikeout("d1"))))
      .toMatchObject({ bases: "- - -", out: 1, due: "d2" })
    expect(listed(boxFourLedger(...twoAndTwo, markedStrikeout("d1"))))
      .toEqual([entry("6@A#0", kinds.MissedCountStrikeout, "8.02(c)")])
  })

  it("on 2-2 unmarked: StrikeoutWithoutThreeStrikes", () => {
    expectRefusal({
      seed: {},
      events: [...twoAndTwo, strikeout("d1")],
      refusal: (event) => new StrikeoutWithoutThreeStrikes({
        event, count: { balls: 2, strikes: 2 },
      }),
    })
  })

  it("on 2-2 marked missedCountWalk: StrikeoutWithoutThreeStrikes", () => {
    expectRefusal({
      seed: {},
      events: [...twoAndTwo, markedStrikeout("d1", kinds.MissedCountWalk)],
      refusal: (event) => new StrikeoutWithoutThreeStrikes({
        event, count: { balls: 2, strikes: 2 },
      }),
    })
  })

  it("on three strikes: DivergenceNotNeeded", () => {
    expectRefusal({
      seed: {},
      events: [...pitches("CCC"), markedStrikeout("d1")],
      refusal: (event) =>
        new DivergenceNotNeeded({ event, kind: kinds.MissedCountStrikeout }),
    })
  })
})
