import { expect, it } from "@effect/vitest"
import { String as Str } from "effect"
import { Base } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { markedWalk, pitches } from "../support/divergence.ts"
import { complete, ledgerOf, projected } from "../support/export.ts"
import {
  balk, between, byWildPitch, home, onPitch, otherAdvance, play, reached,
  stolenBase, strikeout, thrown, walk, withError,
} from "../support/plays.ts"
import { dueForStrikeouts } from "../support/worked/setup.ts"

const results = BatterResult.enums
const { First, Second, Third } = Base.enums
const { Catcher, LeftField } = FieldingPosition.enums
const onFirst = [walk("d1")]
const onFirstAndSecond = [...onFirst, walk("d2")]
const loaded = [...onFirstAndSecond, walk("d3")]
const intentionalBall = thrown(PitchOutcome.enums.IntentionalBall)
const inside = (batter: string) => play(results.HomeRun, batter, {
  marks: [PlayMark.enums.InsideTheParkHomeRun], fielders: [LeftField],
})

const expectEnding = (
  events: ReadonlyArray<EncodedGameEvent>, ...endings: ReadonlyArray<string>
) => {
  const result = projected(ledgerOf(...events))
  complete(result)
  const lines = result.text.trimEnd().split("\n")
  const suffix = (ending: string, index: number) =>
    (lines.at(index - endings.length) ?? Str.empty).slice(-ending.length)
  expect(endings.map(suffix)).toEqual(endings)
}

it.each([
  { name: "ordinary walk", events: [walk("d4")], field: "W.3-H;2-3;1-2" },
  { name: "pitched intentional walk", events: [
    intentionalBall, intentionalBall, intentionalBall, intentionalBall,
    play(results.IntentionalWalk, "d4"),
  ], field: "IW.3-H;2-3;1-2" },
  { name: "hit by pitch", events: [
    thrown(PitchOutcome.enums.HitBatter), play(results.HitByPitch, "d4"),
  ], field: "HP.3-H;2-3;1-2" },
  { name: "catcher's interference", events: [
    play(results.CatchersInterference, "d4", { fielders: [Catcher] }),
  ], field: "C/E2.3-H;2-3;1-2" },
  { name: "ground-rule double", events: [play(results.GroundRuleDouble, "d4")],
    field: "DGR.3-H;2-H;1-3" },
  { name: "home run", events: [play(results.HomeRun, "d4")],
    field: "HR.3-H;2-H;1-H" },
  { name: "inside-the-park home run", events: [inside("d4")],
    field: "HR7/IPHR.3-H;2-H;1-H" },
  { name: "balk between pitches", events: [between([balk])],
    field: "BK.3-H;2-3;1-2" },
])("writes each advance with the bases loaded for $name",
  ({ events, field }) => {
    expectEnding([...loaded, ...events],
      ",W", ",W.1-2", ",W.2-3;1-2", `,${field}`)
  })

it("writes the advance and pitches on a signaled intentional walk", () => {
  expectEnding([...onFirst, play(results.IntentionalWalkSignaled, "d2")],
    ",VVVV,IW.1-2")
})

it("leaves the runner on second unstated on a walk", () => {
  expectEnding([play(results.Double, "d1"), walk("d2")], ",W")
})

it("adds other advances when the crossing from third is stated", () => {
  expectEnding([...loaded, walk("d4", { runners: { [Third]: home() } })],
    ",W.3-H;2-3;1-2")
})

it("preserves a stated advance from first to third on a walk", () => {
  const statedWalk = walk("d2", { runners: { [First]: reached(Third) } })
  expectEnding([...onFirst, statedWalk], ",W.1-3")
})

it("preserves the pitcher's throwing error on a stated advance", () => {
  const statedWalk = walk("d2", {
    runners: { [First]: withError(reached(Third)) },
  })
  expectEnding([...onFirst, statedWalk], ",W.1-3(E1/TH)")
})

it("preserves a wild pitch on a stated crossing and adds the advance from first", () => {
  const statedWalk = walk("d4", {
    runners: { [Third]: home(), [Second]: byWildPitch(home()) },
  })
  expectEnding([...loaded, statedWalk], ",W.3-H;2-H(WP);1-2")
})

it("writes only the steal for the runner on a walk plus a steal", () => {
  expectEnding([...onFirst, walk("d2", { alongside: [stolenBase(Second)] })],
    ",W+SB2")
})

it("preserves a stated advance alongside a steal by the same runner", () => {
  expectEnding([...onFirst, walk("d2", {
    alongside: [stolenBase(Second)], runners: { [First]: reached(Second) },
  })], ",W+SB2.1-2")
})

it("writes only the steal for the runner on a steal", () => {
  expectEnding([...onFirst, between([stolenBase(Second)])], ",SB2")
})

it("adds the advance from first when the runner on second steals third", () => {
  expectEnding([...onFirstAndSecond,
    walk("d3", { alongside: [stolenBase(Third)] })], ",W+SB3.1-2")
})

it("writes the ground-rule double award from the base held at the pitch", () => {
  expectEnding([play(results.Single, "d1"), thrown(PitchOutcome.enums.InPlay),
    onPitch([otherAdvance], { [First]: reached(Second) }),
    play(results.GroundRuleDouble, "d2")], ",DGR.2-3")
})

it("writes only the winning run on a walk-off inside-the-park home run", () => {
  const outs = dueForStrikeouts(51).map((batter) => strikeout(batter))
  const walks = [walk("b7"), walk("b8"), walk("b9")]
  expectEnding([...outs, ...walks, inside("bumba001")], ",HR7/IPHR.3-H")
})

it("writes a marked walk's advance followed immediately by its note", () => {
  expectEnding([...onFirst, ...pitches("BCBBC"), markedWalk("d2")],
    ",BCBBC,W.1-2", 'com,"$walk awarded with the count 3-2 (OBR rule 8.02(c))"')
})
