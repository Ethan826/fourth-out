// The balk (coordinator ruling 4 and ruling R1, item 4): every runner
// advances one base; a runner safe beyond that needs an error on the
// play, written as a handler's error or a throwing error on any stated
// outcome; a wild-pitch cause alone is not one; any out stands.
import { describe, expect, it } from "@effect/vitest"
import { Bases, DestinationKinds, PlateBases } from "../../src/domain/bases.ts"
import { crossed, reachedAt } from "../../src/features/places.ts"
import { OutcomeConflictsWithAward } from "../../src/features/step.ts"
import type { EncodedOutcome } from "../support/encoded.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import {
  balk,
  between,
  byWildPitch,
  handlerError,
  home,
  out,
  reached,
  stolenBase,
  throwingError,
  withError,
} from "../support/plays.ts"
import { played, view, type Seed } from "../support/step.ts"

const onFirst: Seed = { bases: { [Bases.First]: "d5" } }
const firstAndSecond: Seed = {
  bases: { [Bases.First]: "d5", [Bases.Second]: "d6" },
}

/** The refusal of the runner from first stated at third on a balk. */
const firstToThirdRefused = (outcome: EncodedOutcome) => {
  expectRefusal({
    seed: onFirst,
    events: [between([balk], { [Bases.First]: outcome })],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Bases.First,
        stated: reachedAt(Bases.Third),
        awarded: reachedAt(Bases.Second),
      }),
  })
}

describe("the balk's award", () => {
  it("with nothing stated, every runner advances one base", () => {
    const seed = { bases: { [Bases.First]: "d5", [Bases.Third]: "d7" } }
    expect(view(played(seed, between([balk])))).toMatchObject({
      bases: "- d5 -",
      score: "1-0",
    })
  })

  it("a stated stop short of the award is refused", () => {
    expectRefusal({
      seed: onFirst,
      events: [between([balk], { [Bases.First]: reached(Bases.First) })],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: Bases.First,
          stated: reachedAt(Bases.First),
          awarded: reachedAt(Bases.Second),
        }),
    })
  })

  it("an out beyond the award stands and needs no error", () => {
    const runners = { [Bases.First]: out(PlateBases.HomePlate) }
    const state = played(onFirst, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - -", out: 1 })
  })

  it("a balk's crossing from third, with the award restated", () => {
    const seed = { bases: { [Bases.Third]: "d7" } }
    const state = played(seed, between([balk], { [Bases.Third]: home() }))
    expect(view(state)).toMatchObject({ score: "1-0" })
  })

  it("a stolen home on a balk is the award itself", () => {
    const seed = { bases: { [Bases.Third]: "d7" } }
    const steal = between([balk, stolenBase(PlateBases.HomePlate)])
    expect(view(played(seed, steal))).toMatchObject({
      score: "1-0",
      bases: "- - -",
    })
    expect(crossed).toEqual({ _tag: DestinationKinds.Home })
  })
})

describe("the balk and an error", () => {
  it("first to third on the balk and the pitcher's throwing error", () => {
    const runners = { [Bases.First]: withError(reached(Bases.Third)) }
    const state = played(onFirst, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - d5" })
  })

  it("the error may be written on another runner's outcome", () => {
    const runners = {
      [Bases.Second]: withError(home()),
      [Bases.First]: reached(Bases.Third),
    }
    const state = played(firstAndSecond, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - d5", score: "1-0" })
  })

  it("with no error it is refused, and with a wild pitch as its cause", () => {
    firstToThirdRefused(reached(Bases.Third))
    firstToThirdRefused(byWildPitch(reached(Bases.Third)))
  })

  it("a handler's error alone is an error", () => {
    const runners = { [Bases.First]: handlerError(reached(Bases.Third)) }
    const state = played(onFirst, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - d5" })
  })

  it("a throwing error alone is an error", () => {
    const runners = { [Bases.First]: throwingError(reached(Bases.Third)) }
    const state = played(onFirst, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - d5" })
  })

  it("a handler's error on another runner's outcome is an error", () => {
    const runners = {
      [Bases.Second]: handlerError(home()),
      [Bases.First]: reached(Bases.Third),
    }
    const state = played(firstAndSecond, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - d5", score: "1-0" })
  })

  it("a throwing error on another runner's outcome is an error", () => {
    const runners = {
      [Bases.Second]: throwingError(home()),
      [Bases.First]: reached(Bases.Third),
    }
    const state = played(firstAndSecond, between([balk], runners))
    expect(view(state)).toMatchObject({ bases: "- - d5", score: "1-0" })
  })

  it("a handler's error with a wild-pitch cause is still an error", () => {
    const outcome = byWildPitch(handlerError(reached(Bases.Third)))
    const state = played(onFirst, between([balk], { [Bases.First]: outcome }))
    expect(view(state)).toMatchObject({ bases: "- - d5" })
  })

  it("a throwing error with a wild-pitch cause is still an error", () => {
    const outcome = byWildPitch(throwingError(reached(Bases.Third)))
    const state = played(onFirst, between([balk], { [Bases.First]: outcome }))
    expect(view(state)).toMatchObject({ bases: "- - d5" })
  })
})
