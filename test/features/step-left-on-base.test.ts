// T08a5 rulings 1 and 2 (design section 7.7 as amended on 2026-12-19): on
// a play whose outs bring the half to exactly three, a runner the play
// says nothing about may stay on the base another runner reaches. A
// collision the scorer states, two arrivals beside the stayer, a play off
// the third out and a play past it are refused as before. When the play
// ends the game, the shared base holds the runner who moved onto it.
import { describe, expect, it } from "@effect/vitest"
import { Option, Record as Rec } from "effect"
import {
  Base, DestinationKind, PlateBase, RunnerOrigin,
} from "../../src/domain/bases.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { RunnersOnOneBase } from "../../src/features/step.ts"
import {
  between, home, out, pickoffCaughtStealing, play, reached,
} from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { codesOf } from "../support/resolved.ts"
import { lastApplied, view, type Seed } from "../support/step.ts"

const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums
const R = BatterResult.enums

const twoOn = (outs: number): Seed =>
  ({ outs, bases: { [First]: "d5", [Second]: "d6" } })
const loaded = (outs: number): Seed =>
  ({ outs, bases: { [First]: "d5", [Second]: "d6", [Third]: "d7" } })

/** `5(2)`: the runner from second forced out at third, the rest unstated. */
const forceAtThird = (more: Parameters<typeof play>[2] = Rec.empty()) =>
  play(R.FieldersChoice, "d1", {
    ...more,
    runners: { [Second]: out(PlateBase.enums.Third), ...more.runners },
  })

/** The refusal of two or more runners on first, with their origins. */
const onFirst =
  (...origins: readonly [RunnerOrigin, ...Array<RunnerOrigin>]) =>
  (event: Parameters<Parameters<typeof expectRefusal>[0]["refusal"]>[0]) =>
    new RunnersOnOneBase({ event, base: First, origins })

describe("accepted on the third out", () => {
  it("two out, 5(2), the runner from first unstated: the half ends", () => {
    const result = lastApplied(twoOn(2), forceAtThird())
    expect(codesOf(result)).toEqual({ [B]: "1", [First]: "1", [Second]: "X3" })
    expect(view(result.after)).toMatchObject({
      inn: "B1", out: 0, score: "0-0", bases: "- - -",
    })
  })

  it("keeps the runner from first on first, with nothing stated", () => {
    const result = lastApplied(twoOn(2), forceAtThird())
    const outcomes = Option.map(result.resolution, ({ play: each }) =>
      each.outcomes[First])
    expect(outcomes).toEqual(Option.some(Option.some({
      runner: "d5",
      destination: { _tag: DestinationKind.enums.Reached, base: First },
      stated: Option.none(),
    })))
  })

  it("one out, bases loaded, 5(2)2(3)/GDP: the half ends", () => {
    const result = lastApplied(loaded(1), forceAtThird({
      runners: { [Third]: out(PlateBase.enums.HomePlate) },
    }))
    expect(codesOf(result)).toEqual({
      [B]: "1", [First]: "1", [Second]: "X3", [Third]: "XH",
    })
    expect(view(result.after)).toMatchObject({ inn: "B1", out: 0 })
  })

  it("counts no run that crosses before the third-out force", () => {
    const result = lastApplied(loaded(2), forceAtThird({
      runners: {
        [Third]: home(1), [Second]: out(PlateBase.enums.Third, { order: 2 }),
      },
    }))
    expect(codesOf(result)).toEqual({
      [B]: "1", [First]: "1", [Second]: "X3", [Third]: "h",
    })
    expect(view(result.after)).toMatchObject({ inn: "B1", score: "0-0" })
  })

  it("accepts a runner play: a pickoff caught stealing home", () => {
    const result = lastApplied(loaded(2), between(
      [pickoffCaughtStealing(PlateBase.enums.HomePlate)],
      { [First]: reached(Second) },
    ))
    expect(codesOf(result)).toEqual({
      [First]: "2", [Second]: "2", [Third]: "XH",
    })
    expect(view(result.after)).toMatchObject({ inn: "B1", out: 0 })
  })
})

describe("refused as before", () => {
  const cases: ReadonlyArray<readonly [
    string, Seed, EncodedGameEvent, ReturnType<typeof onFirst>,
  ]> = [
    ["one out: the play does not end the half", twoOn(1), forceAtThird(),
      onFirst(B, First)],
    ["two out: 1-1 stated beside B-1", twoOn(2), forceAtThird({
      runners: { [B]: reached(First), [First]: reached(First) },
    }), onFirst(B, First)],
    ["the batter's default and a stated runner beside the stayer", loaded(2),
      play(R.FieldersChoice, "d1", { runners: {
        [Third]: out(PlateBase.enums.HomePlate), [Second]: reached(First),
      } }), onFirst(B, First, Second)],
    ["the batter and second stated at first beside the stayer", loaded(2),
      play(R.FieldersChoice, "d1", { runners: {
        [B]: reached(First), [Third]: out(PlateBase.enums.HomePlate),
        [Second]: reached(First),
      } }), onFirst(B, First, Second)],
    ["four outs: the collision is refused first", loaded(2), forceAtThird({
      runners: { [Third]: out(PlateBase.enums.HomePlate) },
    }), onFirst(B, First)],
  ]
  it.each(cases)("%s", (_, seed, event, refusal) => {
    expectRefusal({ seed, events: [event], refusal })
  })
})

describe("a third-out play that ends the game", () => {
  const regulation = {
    _tag: GameStatusTag.enums.GameEnded,
    reason: GameEndReason.enums.Regulation,
  }
  const ninth = (seed: Seed): Seed => ({ ...seed, inning: 9, score: [0, 1] })

  it("holds the batter on first, not the runner who stayed", () => {
    const result = lastApplied(ninth(twoOn(2)), forceAtThird())
    expect(result.after.status).toEqual(regulation)
    expect(view(result.after)).toMatchObject({ inn: "T9", out: 3,
      bases: "d1 - -" })
  })

  it("holds a runner who moved from ahead, not the one who stayed", () => {
    const seed = ninth({ outs: 2, bases: { [Second]: "d6", [Third]: "d7" } })
    const result = lastApplied(seed, play(R.FieldedOut, "d1", {
      runners: { [Third]: reached(Second) },
    }))
    expect(codesOf(result)).toEqual({ [B]: "X1", [Second]: "2", [Third]: "2" })
    expect(result.after.status).toEqual(regulation)
    expect(view(result.after)).toMatchObject({ bases: "- d7 -" })
  })
})
