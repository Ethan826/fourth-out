// Which pitch a strikeout at an unknown count is on (coordinator ruling
// R8, F2). When the last pitch recorded, a no-pitch aside, adds a strike
// and leaves the count unknown, the strikeout is on that pitch, and owner
// ruling R3, point B, is judged by it: by the pitch, and by first base and
// the outs when it was thrown. A plain foul is not such a pitch, and an
// observed count or an unknown pitch after it leaves the third strike
// unrecorded, so the state before the play decides, as before.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { BatterMayNotRun } from "../../src/features/step.ts"
import {
  foul,
  observed,
  onPitch,
  passedBall,
  play,
  reached,
  strike,
  strikeout,
  thrown,
} from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { lastApplied, played, view } from "../support/step.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second } = Base.enums
const P = PitchOutcome.enums
const unknown = thrown(P.Unknown)

/** A strikeout with its batter stated safe at first. */
const ranToFirst = strikeout("d1", { runners: { [B]: reached(First) } })

/** One out, a runner on first: the batter is held. */
const held = { outs: 1, bases: { [First]: "d5" } }

/** A passed ball that takes the runner from first to second. */
const emptiesFirst = onPitch([passedBall], { [First]: reached(Second) })

describe("refused: the strike at an unknown count was the third", () => {
  it.each([
    ["an automatic strike", P.AutomaticStrike],
    ["a foul tip", P.FoulTip],
    ["a foul bunt", P.FoulBunt],
  ])("an unknown pitch, then %s", (_, outcome) => {
    expectRefusal({
      seed: {},
      events: [unknown, thrown(outcome), ranToFirst],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })

  it("a swinging strike with first held, then a passed ball", () => {
    expectRefusal({
      seed: held,
      events: [unknown, thrown(P.SwingingStrike), emptiesFirst, ranToFirst],
      refusal: (event) => new BatterMayNotRun({ event }),
    })
  })
})

describe("accepted: the pitch lets him run, or no third strike is", () => {
  it("a foul-fly error clears the preceding possible third strike", () => {
    const missedFoul = play(BatterResult.enums.FoulFlyError, "d1", {
      runners: { [First]: reached(Second) },
    })
    const events = [unknown, thrown(P.SwingingStrike), missedFoul]
    expect(played(held, ...events).plateAppearance.mayRunOnThirdStrike)
      .toEqual(Option.none())
    expect(view(played(held, ...events, ranToFirst)).bases).toBe("d1 d5 -")
  })

  it("an unknown pitch, then a swinging strike with first empty", () => {
    const swinging = thrown(P.SwingingStrike)
    const applied = lastApplied({}, unknown, swinging, ranToFirst)
    expect(view(applied.after)).toMatchObject({ out: 0, bases: "d1 - -" })
  })

  // A strikeout right after an observed count meets the count check (f)
  // first, so the observed count is shown in the state it leaves, and the
  // strikeout follows a called third strike with first empty.
  it("an unknown pitch and an automatic strike, then an observed count", () => {
    const events = [unknown, thrown(P.AutomaticStrike), observed(0, 2)]
    const plate = played({}, ...events).plateAppearance
    expect(plate.mayRunOnThirdStrike).toEqual(Option.none())
    const applied = lastApplied({}, ...events, strike, ranToFirst)
    expect(view(applied.after)).toMatchObject({ out: 0, bases: "d1 - -" })
  })

  it("an unknown pitch, an automatic strike, another unknown pitch", () => {
    const applied = lastApplied(
      {},
      unknown,
      thrown(P.AutomaticStrike),
      unknown,
      ranToFirst,
    )
    expect(view(applied.after)).toMatchObject({ out: 0, bases: "d1 - -" })
  })

  it("an unknown pitch, a foul with first held, then a passed ball", () => {
    const applied = lastApplied(held, unknown, foul, emptiesFirst, ranToFirst)
    expect(view(applied.after)).toMatchObject({ out: 1, bases: "d1 d5 -" })
  })
})
