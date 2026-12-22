import { describe, expect, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { RuleDivergence } from "../../src/domain/divergence.ts"
import { BatterPlay, Pitch } from "../../src/domain/events.ts"
import { ExportPlay, PitchSequenceItem } from "../../src/domain/export.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { batterPlay, home, pitch } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"

const kinds = RuleDivergence.enums
const walk = batterPlay(BatterResult.enums.Walk, "d1", {
  runners: { [Base.enums.Third]: home() },
})
const markedWalk = { ...walk, divergence: kinds.MissedCountWalk }
const ball = pitch(PitchOutcome.enums.Ball)
const markedBall = {
  ...ball,
  divergence: {
    kind: kinds.MissedCountContinued, umpireCount: { balls: 3, strikes: 2 },
  },
}

describe("the export writer's input refuses a divergence mark", () => {
  it("an export play decodes without the mark and is refused with it", () => {
    expect(Result.isSuccess(Schema.decodeUnknownResult(ExportPlay)(walk)))
      .toBe(true)
    expect(Result.isFailure(Schema.decodeUnknownResult(ExportPlay)(markedWalk)))
      .toBe(true)
  })

  it("a pitch item decodes without the mark and is refused with it", () => {
    expect(Result.isSuccess(Schema.decodeUnknownResult(PitchSequenceItem)(ball)))
      .toBe(true)
    expect(Result.isFailure(
      Schema.decodeUnknownResult(PitchSequenceItem)(markedBall),
    )).toBe(true)
  })

  it("a marked recorded play or pitch is refused on encoding", () => {
    const play = decoded(Schema.decodeUnknownResult(BatterPlay)(markedWalk))
    const thrown = decoded(Schema.decodeUnknownResult(Pitch)(markedBall))
    expect(Result.isFailure(Schema.encodeResult(ExportPlay)(play))).toBe(true)
    expect(Result.isFailure(Schema.encodeResult(PitchSequenceItem)(thrown)))
      .toBe(true)
  })

  it("the same play and pitch unmarked encode", () => {
    const play = decoded(Schema.decodeUnknownResult(BatterPlay)(walk))
    const thrown = decoded(Schema.decodeUnknownResult(Pitch)(ball))
    expect(Schema.encodeResult(ExportPlay)(play)).toEqual(Result.succeed(walk))
    expect(Schema.encodeResult(PitchSequenceItem)(thrown))
      .toEqual(Result.succeed(ball))
  })
})
