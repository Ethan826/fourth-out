// The open plate appearance (coordinator ruling R1, items 3 and 7): which
// event an onPitch runner play attaches to; the plate appearance's first
// reference, set by the first applied event of any kind and never by a
// refused one; and what travels with a runner from base to base.
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Half } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import { NoPitchForRunnerPlay, step } from "../../src/features/step.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import {
  ball,
  between,
  comment,
  observed,
  onPitch,
  override,
  passedBall,
  reached,
  stolenBase,
  strike,
  thrown,
  throwTo,
  walk,
  wildPitch,
} from "../support/plays.ts"
import {
  after,
  at,
  eventRef,
  lastApplied,
  played,
  playerId,
  seeded,
  view,
} from "../support/step.ts"

const onFirst = { bases: { [Base.enums.First]: "d5" } }

/** The passed ball under test, on the pitch before it. */
const passed = onPitch([passedBall], {
  [Base.enums.First]: reached(Base.enums.Second),
})

/** A runner play between pitches that holds the runner on first. */
const stealHeld = between([stolenBase(Base.enums.Second)], {
  [Base.enums.First]: reached(Base.enums.First),
})

/** The relief pitcher charged with a runner. */
const relief = override(Base.enums.First, "relief1")

describe("ruling R1, item 3: an onPitch play needs a pitch just before", () => {
  it.each<readonly [string, ReadonlyArray<EncodedGameEvent>]>([
    ["just after a pitch", [ball]],
    ["after a pitch and an observed count", [ball, observed(1, 0)]],
    ["after a pitch and a comment", [ball, comment("")]],
    ["after a pitch and a responsibility override", [ball, relief]],
  ])("is applied %s", (_, before) => {
    expect(view(played(onFirst, ...before, passed)).bases).toBe("- d5 -")
  })

  it.each<readonly [string, ReadonlyArray<EncodedGameEvent>]>([
    ["with no event before it", []],
    ["after a no-pitch", [ball, thrown(PitchOutcome.enums.NoPitch)]],
    ["after a pickoff throw in between", [ball, throwTo(Base.enums.First)]],
    ["after another runner play in between", [ball, onPitch([wildPitch])]],
    ["after a runner play between pitches", [ball, stealHeld]],
  ])("is refused %s", (_, before) => {
    expectRefusal({
      seed: onFirst,
      events: [...before, passed],
      refusal: (event) => new NoPitchForRunnerPlay({ event }),
    })
  })
})

describe("ruling R1, item 7: the plate appearance's first reference", () => {
  it("is none until an event is applied, then the first of any kind", () => {
    expect(seeded({}).plateAppearance.firstEvent).toEqual(Option.none())
    const afterComment = played({}, comment("leadoff"), ball)
    expect(afterComment.plateAppearance.firstEvent).toEqual(
      Option.some(eventRef("2@A#0")),
    )
  })

  it.each<readonly [string, EncodedGameEvent]>([
    ["a pitch", ball],
    ["a no-pitch", thrown(PitchOutcome.enums.NoPitch)],
    ["an observed count", observed(1, 1)],
    ["a comment", comment("")],
    ["a responsibility override", relief],
    ["a pickoff throw", throwTo(Base.enums.First)],
    ["a runner play", between([stolenBase(Base.enums.Second)])],
  ])("is set by %s, and a later pitch keeps it", (_, opener) => {
    const opened = played(onFirst, opener)
    const pitched = played(onFirst, opener, ball, ball)
    expect(opened.plateAppearance.firstEvent).toEqual(
      Option.some(eventRef("2@A#0")),
    )
    expect(pitched.plateAppearance.firstEvent).toEqual(
      Option.some(eventRef("2@A#0")),
    )
  })

  it("is never set by a refused event", () => {
    const state = seeded({})
    expect(Result.isFailure(step(state, at("2@A#0", walk("d2"))))).toBe(true)
    const next = step(state, at("3@A#0", ball))
    const first =
      Result.isSuccess(next) && next.success.after.plateAppearance.firstEvent
    expect(first).toEqual(Option.some(eventRef("3@A#0")))
  })

  it("is none again for the next batter's plate appearance", () => {
    const state = played({}, comment(""), walk("d1"))
    expect(state.plateAppearance.firstEvent).toEqual(Option.none())
  })
})

describe("what travels with a runner", () => {
  it("his reach, pitcher, catcher and override go with him", () => {
    const walked = played({}, walk("d1"))
    const charged = played({}, walk("d1"), relief)
    const wild = onPitch([wildPitch], {
      [Base.enums.First]: reached(Base.enums.Third),
    })
    const moved = lastApplied({}, walk("d1"), relief, ball, wild).after
    const expected = {
      player: playerId("d1"),
      reachedOn: { _tag: ReachedOnTag.enums.ReachedOnPlay,
        event: eventRef("2@A#0") },
      pitcher: Option.some(playerId("bp")),
      catcher: Option.some(playerId("b7")),
    }
    const chargedTo = Option.some(playerId("relief1"))
    expect(walked.bases[Base.enums.First]).toEqual(
      Option.some({ ...expected, responsiblePitcher: Option.none() }),
    )
    expect(charged.bases[Base.enums.First]).toEqual(
      Option.some({ ...expected, responsiblePitcher: chargedTo }),
    )
    expect(moved.bases[Base.enums.Third]).toEqual(
      Option.some({ ...expected, responsiblePitcher: chargedTo }),
    )
    expect(view(moved).bases).toBe("- - d1")
  })

  it("in the bottom half, a corrected reach and the visitors' battery", () => {
    const reach = "4@B#2 (9@C)"
    const wild = onPitch([wildPitch], {
      [Base.enums.First]: reached(Base.enums.Third),
    })
    const moved = after(
      seeded({ half: Half.enums.Bottom }),
      at(reach, walk("bumba001")),
      at("5@B#1 (11@C)", relief),
      at("6@B#3", ball),
      at("7@B#1", wild),
    )
    expect(moved.bases[Base.enums.Third]).toEqual(
      Option.some({
        player: playerId("bumba001"),
        reachedOn: { _tag: ReachedOnTag.enums.ReachedOnPlay,
          event: eventRef(reach) },
        pitcher: Option.some(playerId("morrj001")),
        catcher: Option.some(playerId("d9")),
        responsiblePitcher: Option.some(playerId("relief1")),
      }),
    )
    expect(view(moved).bases).toBe("- - bumba001")
  })

  it("a responsibility override changes nothing else", () => {
    const before = played(onFirst, ball, strike)
    const charged = played(onFirst, ball, strike, relief)
    expect(view(charged)).toEqual(view(before))
    expect(charged.plateAppearance).toEqual(before.plateAppearance)
  })
})
