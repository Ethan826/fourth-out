// Near misses of the count and the pending result that the step must
// apply (the T04 task's table and coordinator ruling R1, item 9), each
// beside the refusal it is close to. Each asserts the state the rules
// give, not just that the event was applied. The walks, the balk and the
// runner plays have their own files.
import { describe, expect, it } from "@effect/vitest"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { Base } from "../../src/domain/bases.ts"
import {
  PitchAfterPlateAppearanceEnded,
  PlayInconsistentWithPitch,
  StrikeoutWithoutThreeStrikes,
  WalkWithoutFourBalls,
} from "../../src/features/step.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import {
  ball,
  between,
  caughtStealing,
  foul,
  observed,
  onPitch,
  passedBall,
  play,
  reached,
  strike,
  strikeout,
  thrown,
  walk,
} from "../support/plays.ts"
import { applied, at, played, view } from "../support/step.ts"

const signaled = (batter: string) =>
  play(BatterResult.enums.IntentionalWalkSignaled, batter)
const unknown = thrown(PitchOutcome.enums.Unknown)
const noPitch = thrown(PitchOutcome.enums.NoPitch)
const foulBunt = thrown(PitchOutcome.enums.FoulBunt)

describe("the count's near misses", () => {
  it("a foul at two strikes leaves the count; a foul bunt is strike 3", () => {
    expect(view(played({}, strike, strike, foul)).count).toBe("0-2")
    const bunt = played({}, strike, strike, foulBunt)
    expect(view(bunt).count).toBe("0-3")
    expect(bunt.plateAppearance.pending).toBe(PendingResult.enums.ThirdStrike)
    const out = played({}, strike, strike, foulBunt, strikeout("d1"))
    expect(view(out)).toMatchObject({ out: 1, due: "d2" })
  })

  it("a walk after an unknown pitch, and after no pitch at all", () => {
    expect(view(played({}, ball, unknown, walk("d1")))).toMatchObject({
      bases: "d1 - -",
      due: "d2",
    })
    expect(view(played({}, walk("d1")))).toMatchObject({
      bases: "d1 - -",
      due: "d2",
    })
  })

  it("a known count turns unknown, stays so, and returns when observed", () => {
    expect(view(played({}, ball, strike, unknown)).count).toBe("?")
    const still = played({}, ball, strike, unknown, ball, foul)
    expect(view(still).count).toBe("?")
    const back = played({}, ball, strike, unknown, ball, observed(3, 1))
    expect(view(back).count).toBe("3-1")
    const walked = played(
      {},
      ball,
      strike,
      unknown,
      observed(3, 1),
      ball,
      walk("d1"),
    )
    expect(view(walked)).toMatchObject({ due: "d2" })
    expectRefusal({
      seed: {},
      events: [unknown, observed(3, 1), walk("d1")],
      refusal: (event) =>
        new WalkWithoutFourBalls({ event, count: { balls: 3, strikes: 1 } }),
    })
  })
})

describe("the count checks need a recorded pitch (design section 8.3)", () => {
  it("an observed count of 3-2 alone, then a walk, is applied", () => {
    expect(view(played({}, observed(3, 2), walk("d1")))).toMatchObject({
      bases: "d1 - -",
      due: "d2",
      count: "0-0",
    })
  })

  it("an observed count of 3-2 alone, then a strikeout, is applied", () => {
    const state = played({}, observed(3, 2), strikeout("d1"))
    expect(view(state)).toMatchObject({ out: 1, due: "d2", count: "0-0" })
  })

  it("no-pitches and an observed count, then a walk, are applied", () => {
    const state = played({}, noPitch, observed(3, 2), noPitch, walk("d1"))
    expect(view(state)).toMatchObject({ bases: "d1 - -", due: "d2" })
  })

  it("a ball, then an observed count of 3-2, then a walk, is refused", () => {
    expectRefusal({
      seed: {},
      events: [ball, observed(3, 2), walk("d1")],
      refusal: (event) =>
        new WalkWithoutFourBalls({ event, count: { balls: 3, strikes: 2 } }),
    })
  })

  it("a ball, then an observed count of 3-2, then a strikeout: refused", () => {
    expectRefusal({
      seed: {},
      events: [ball, observed(3, 2), strikeout("d1")],
      refusal: (event) =>
        new StrikeoutWithoutThreeStrikes({
          event,
          count: { balls: 3, strikes: 2 },
        }),
    })
  })
})

describe("the pending result's near misses", () => {
  const onFirst = { bases: { [Base.enums.First]: "d5" } }
  const passed = onPitch([passedBall], {
    [Base.enums.First]: reached(Base.enums.Second),
  })

  it("a passed ball, then the batter play, after strike three", () => {
    const state = played(onFirst, strike, strike, strike, passed)
    expect(state.plateAppearance.pending).toBe(PendingResult.enums.ThirdStrike)
    expect(view(state)).toMatchObject({ bases: "- d5 -", count: "0-3" })
    const out = played(onFirst, strike, strike, strike, passed, strikeout("d1"))
    expect(view(out)).toMatchObject({
      out: 1,
      bases: "- d5 -",
      due: "d2",
      count: "0-0",
    })
  })

  it("thirdStrike is still held after the passed ball", () => {
    for (const next of [ball, observed(0, 0)]) {
      expectRefusal({
        seed: onFirst,
        events: [strike, strike, strike, passed, next],
        refusal: (event) =>
          new PitchAfterPlateAppearanceEnded({
            event,
            pending: PendingResult.enums.ThirdStrike,
          }),
      })
    }
  })

  it("a third out on the bases, a result pending, then a fresh count", () => {
    const state = played(
      { outs: 2, bases: { [Base.enums.First]: "d5" } },
      ball,
      ball,
      ball,
      ball,
      between([caughtStealing(Base.enums.Second)]),
    )
    expect(view(state)).toMatchObject({
      inn: "B1",
      out: 0,
      bases: "- - -",
      due: "bumba001",
      count: "0-0",
    })
    expect(state.plateAppearance.pending).toBe(PendingResult.enums.Open)
  })
})

describe("claim C5: the signaled intentional walk", () => {
  it.each([
    ["0-0 with no pitch", []],
    ["1-1", [ball, strike]],
    ["3-2", [ball, ball, ball, strike, strike]],
    ["an unknown count", [unknown]],
  ] as const)("is applied at %s, the count left as it was", (_, pitches) => {
    const before = played({}, ...pitches)
    const result = applied(before, at("50@A#0", signaled("d1")))
    expect(view(result.after)).toMatchObject({
      bases: "d1 - -",
      due: "d2",
      count: "0-0",
    })
    expect(view(before).count).toBe(view(played({}, ...pitches)).count)
  })

  it("is refused after a fourth ball and after a ball in play", () => {
    expectRefusal({
      seed: {},
      events: [ball, ball, ball, ball, signaled("d1")],
      refusal: (event) =>
        new PlayInconsistentWithPitch({
          event,
          pending: PendingResult.enums.FourthBall,
          result: BatterResult.enums.IntentionalWalkSignaled,
        }),
    })
    expectRefusal({
      seed: {},
      events: [ball, strike, thrown(PitchOutcome.enums.InPlay), signaled("d1")],
      refusal: (event) =>
        new PlayInconsistentWithPitch({
          event,
          pending: PendingResult.enums.BallInPlay,
          result: BatterResult.enums.IntentionalWalkSignaled,
        }),
    })
  })

  it("a pitched intentional walk at 1-1 is WalkWithoutFourBalls", () => {
    expectRefusal({
      seed: {},
      events: [ball, strike, play(BatterResult.enums.IntentionalWalk, "d1")],
      refusal: (event) =>
        new WalkWithoutFourBalls({ event, count: { balls: 1, strikes: 1 } }),
    })
  })
})
