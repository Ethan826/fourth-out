// What the strict decoders refuse, vocabulary layer (T03, property 1;
// coordinator rulings F1 and F6): an unknown value in a field of each
// vocabulary, a Retrosheet letter in place of a word, the wrong case, and
// a trailing space. Each case changes one fact of a fixed control and
// asserts the whole path of every issue.
import { describe, expect, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { decodeGameEvent } from "../../src/domain/events.ts"
import { decodeGameSetup, IllegalLineupReason } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import {
  batterPlayControl,
  eventControls,
  pickoffThrowControl,
  pitchControl,
  separateDesignatedHitter,
} from "../support/controls.ts"
import { refused, vocabularyCases } from "../support/event-refusals.ts"
import { refusedAt } from "../support/issues.ts"

describe("the controls", () => {
  it.each(Object.entries(eventControls))("%s decodes", (_, control) => {
    expect(Result.isSuccess(decodeGameEvent(control))).toBe(true)
  })
})

describe("an unknown value in a field of each vocabulary", () => {
  it.each(vocabularyCases)("%s", (_, input, path) => {
    expect(refused(input)).toEqual([path])
  })

  it("RulesProfile, by the setup decoder", () => {
    const setup = { ...separateDesignatedHitter, rulesProfile: "mlbPostseason" }
    expect(refusedAt(decodeGameSetup(setup))).toEqual([["rulesProfile"]])
  })

  it("IllegalLineupReason, which no event holds, by its own schema", () => {
    const decode = Schema.decodeUnknownResult(IllegalLineupReason)
    expect(refusedAt(decode("positionUnfilled"))).toEqual([[]])
  })
})

describe("a value spelled another way", () => {
  it("a Retrosheet letter in place of a word", () => {
    expect(refused({ ...pitchControl, outcome: "B" })).toEqual([["outcome"]])
    expect(refused({ ...batterPlayControl, result: "K" })).toEqual([["result"]])
    expect(refused({ ...batterPlayControl, marks: ["SF"] })).toEqual([["marks", 0]])
  })

  it("a value in the wrong case", () => {
    expect(refused({ ...pitchControl, outcome: "Ball" })).toEqual([["outcome"]])
    expect(refused({ ...pitchControl, _tag: "Pitch" })).toEqual([[]])
  })

  it("a value with a space after it", () => {
    expect(
      refused({ ...pitchControl, outcome: `${PitchOutcome.enums.Ball} ` }),
    ).toEqual([["outcome"]])
    expect(
      refused({ ...pickoffThrowControl, base: `${Base.enums.First} ` }),
    ).toEqual([["base"]])
  })
})
