import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { RuleDivergence } from "../../src/domain/divergence.ts"
import { Team } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, RunnerPlayKind, RunnerPlayTiming } from "../../src/domain/plays.ts"
import { decodeRawPlayLine, decodeStatedPlay } from "../../src/domain/raw-line.ts"
import {
  batterPlay, home, out, pitch, runnerPlay, without,
} from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const kinds = RuleDivergence.enums
const batter = batterPlay(BatterResult.enums.FieldedOut, "d1", {
  runners: { [Third]: home() },
})
const stated = { ...without(batter, "assertedBatter"), listed: [B, Third] }
const steal = {
  _tag: RunnerPlayKind.enums.StolenBase, base: Second, fielders: [],
}
const runner = runnerPlay([steal], RunnerPlayTiming.enums.BetweenPitches)
const raw = { inning: 1, side: Team.enums.VisitingTeam, batter: "d1", pitches: [] }

const decodePlay = decodeStatedPlay
const decodeLine = decodeRawPlayLine

it("decodes both stated variants, including origins named by result and parts", () => {
  const decodedBatter = decoded(decodePlay(stated))
  const decodedRunner = decoded(decodePlay({ ...runner, listed: [First] }))
  expect(decodedBatter.listed).toEqual([B, Third])
  expect(decodedRunner.listed).toEqual([First])
  expect(decodedBatter).toHaveProperty("runners")
  expect(decoded(decodeLine({ ...raw, play: stated })).play)
    .toEqual(Option.some(decodedBatter))
})

it("unknown count and NP decode as none", () => {
  const line = decoded(decodeLine(raw))
  expect(line.count).toEqual(Option.none())
  expect(line.play).toEqual(Option.none())
  expect(line.pitches).toEqual([])
})

it("accepts the maximum count 3-2 and refuses 4-0 and 0-3", () => {
  expect(Result.isSuccess(decodeLine({ ...raw, count: { balls: 3, strikes: 2 } })))
    .toBe(true)
  expect(Result.isFailure(decodeLine({ ...raw, count: { balls: 4, strikes: 0 } })))
    .toBe(true)
  expect(Result.isFailure(decodeLine({ ...raw, count: { balls: 0, strikes: 3 } })))
    .toBe(true)
})

it.each([
  [B, Third, Third], [B], [B, Third, Second],
])("refuses an invalid listing (%s)", (...listed) => {
  expect(Result.isFailure(decodePlay({ ...stated, listed }))).toBe(true)
})

describe("a divergence mark, which the line has no syntax for", () => {
  const thrown = pitch(PitchOutcome.enums.Ball)

  it("the same play and pitch with no mark decode", () => {
    expect(Result.isSuccess(decodeLine({ ...raw, pitches: [thrown], play: stated })))
      .toBe(true)
  })

  it("refuses a stated play with a mark", () => {
    expect(Result.isFailure(decodeLine({
      ...raw, pitches: [thrown],
      play: { ...stated, divergence: kinds.MissedCountWalk },
    }))).toBe(true)
  })

  it("refuses a pitch with a mark", () => {
    expect(Result.isFailure(decodeLine({
      ...raw, play: stated,
      pitches: [{ ...thrown, divergence: {
        kind: kinds.MissedCountContinued, umpireCount: { balls: 3, strikes: 2 },
      } }],
    }))).toBe(true)
  })
})

it("refuses an asserted batter, order or force-removed flag on a stated play", () => {
  expect(Result.isFailure(decodePlay({ ...stated, assertedBatter: "d1" })))
    .toBe(true)
  expect(Result.isFailure(decodePlay({
    ...stated, runners: { [Third]: home(1) },
  }))).toBe(true)
  expect(Result.isFailure(decodePlay({
    ...stated, runners: { [Third]: out(Third, { forceRemovedAtOut: true }) },
  }))).toBe(true)
  expect(Result.isFailure(decodePlay({
    ...runner, listed: [B],
  }))).toBe(true)
})
