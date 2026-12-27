import { expect, expectTypeOf, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { RuleDivergence } from "../../src/domain/divergence.ts"
import { ExportPlay, PitchMarker, PitchSequenceItem } from
  "../../src/domain/export.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { strictParsing } from "../../src/domain/strict.ts"
import { batterPlay, pitch } from "../support/encoded.ts"
import { between, stolenBase, throwTo } from "../support/plays.ts"

type MemberKeys<Each> = Each extends unknown ? keyof Each : never

it("has no divergence key on any decoded play or pitch sequence member", () => {
  expectTypeOf<Extract<"divergence", MemberKeys<ExportPlay>>>().toBeNever()
  expectTypeOf<Extract<"divergence", MemberKeys<PitchSequenceItem>>>().toBeNever()
})

const decodePlay = Schema.decodeUnknownResult(ExportPlay, strictParsing)
const decodePitch = Schema.decodeUnknownResult(PitchSequenceItem, strictParsing)
const walkMark = RuleDivergence.enums.MissedCountWalk
const pitchMark = {
  kind: RuleDivergence.enums.MissedCountContinued,
  umpireCount: { balls: 3, strikes: 2 },
}

it.each([
  batterPlay(BatterResult.enums.Walk, "d1"),
  between([stolenBase(Base.enums.Second)]),
].map((event) => ({ event })))(
  "strictly rejects a divergence key on a $event._tag", ({ event }) => {
    expect(Result.isSuccess(decodePlay(event))).toBe(true)
    expect(Result.isFailure(decodePlay({ ...event, divergence: walkMark })))
      .toBe(true)
    expect(Result.isFailure(decodePlay({ ...event, divergence: undefined })))
      .toBe(true)
  })

it.each([
  pitch(PitchOutcome.enums.Ball),
  throwTo(Base.enums.First),
  { _tag: PitchMarker.enums.RunnerPlay },
].map((event) => ({ event })))(
  "strictly rejects a divergence key on a $event._tag", ({ event }) => {
    expect(Result.isSuccess(decodePitch(event))).toBe(true)
    expect(Result.isFailure(decodePitch({ ...event, divergence: pitchMark })))
      .toBe(true)
    expect(Result.isFailure(decodePitch({ ...event, divergence: undefined })))
      .toBe(true)
  })
