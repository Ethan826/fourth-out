// A ground-rule double awards each runner two bases from the base he
// held when the pitch was made (design section 7.7; OBR rule
// 5.06(b)(4)(F); coordinator ruling R6, F1). With the pending result
// ballInPlay that is the base he held when the in-play pitch was thrown,
// whatever runner play came after it; with no recorded in-play pitch it
// is the base he holds before the play. Every case runs from the state
// `start` gives. Codes: "1" to "3" safe there, "H" a run that counts.
import { describe, expect, it } from "@effect/vitest"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { crossed, reachedAt } from "../../src/features/places.ts"
import { OutcomeConflictsWithAward } from "../../src/features/step.ts"
import type { EncodedOutcome } from "../support/encoded.ts"
import {
  ball,
  between,
  home,
  onPitch,
  otherAdvance,
  play,
  reached,
  thrown,
  wildPitch,
} from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { codesOf } from "../support/resolved.ts"
import { lastApplied, view } from "../support/step.ts"

const R = BatterResult.enums
const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums

/** An in-play pitch. */
const inPlay = thrown(PitchOutcome.enums.InPlay)

/** D2's ground-rule double, with the runners' outcomes given. */
const groundRule = (runners: Record<string, EncodedOutcome> = {}) =>
  play(R.GroundRuleDouble, "d2", { runners })

/** D1 on first, from his single. */
const single = play(R.Single, "d1")

describe("a runner play between the in-play pitch and the play", () => {
  const moved = onPitch([otherAdvance], { [First]: reached(Second) })
  const movedOn = onPitch([otherAdvance], { [Second]: reached(Third) })

  it("from first at the pitch, on second before the play: third", () => {
    const applied = lastApplied({}, single, inPlay, moved, groundRule())
    expect(codesOf(applied)).toEqual({ [B]: "2", [Second]: "3" })
    expect(view(applied.after)).toMatchObject({
      bases: "- d2 d1",
      score: "0-0",
    })
  })

  it("from first at the pitch, stated home: refused, award third", () => {
    expectRefusal({
      seed: {},
      events: [single, inPlay, moved, groundRule({ [Second]: home() })],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: Second,
          stated: crossed,
          awarded: reachedAt(Third),
        }),
    })
  })

  it("from second at the pitch, on third before the play: scores", () => {
    const double = play(R.Double, "d1")
    const applied = lastApplied({}, double, inPlay, movedOn, groundRule())
    expect(codesOf(applied)).toEqual({ [B]: "2", [Third]: "H" })
    expect(view(applied.after)).toMatchObject({
      bases: "- d2 -",
      score: "1-0",
    })
  })
})

describe("the base held at the pitch, where nothing moved him", () => {
  it("from first, not moved after the pitch: third", () => {
    const applied = lastApplied({}, single, inPlay, groundRule())
    expect(codesOf(applied)).toEqual({ [B]: "2", [First]: "3" })
    expect(view(applied.after)).toMatchObject({ bases: "- d2 d1" })
  })
})

describe("no in-play pitch recorded: the base before the play", () => {
  const cases: ReadonlyArray<
    readonly [string, ReadonlyArray<EncodedGameEvent>]
  > = [
    [
      "no pitch at all, a runner play before it",
      [between([otherAdvance], { [First]: reached(Second) })],
    ],
    [
      "a ball, a wild pitch, then the play with no pitch",
      [ball, onPitch([wildPitch], { [First]: reached(Second) })],
    ],
  ]

  it.each(cases)("%s: from second, scores", (_, middle) => {
    const applied = lastApplied({}, single, ...middle, groundRule())
    expect(codesOf(applied)).toEqual({ [B]: "2", [Second]: "H" })
    expect(view(applied.after)).toMatchObject({
      bases: "- d2 -",
      score: "1-0",
    })
  })
})

describe("a runner play, then a new in-play pitch", () => {
  it("a ball, a wild pitch to second, an in-play pitch: scores", () => {
    const wild = onPitch([wildPitch], { [First]: reached(Second) })
    const applied = lastApplied({}, single, ball, wild, inPlay, groundRule())
    expect(codesOf(applied)).toEqual({ [B]: "2", [Second]: "H" })
    expect(view(applied.after)).toMatchObject({
      bases: "- d2 -",
      score: "1-0",
    })
  })
})
