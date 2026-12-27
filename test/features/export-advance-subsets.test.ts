import { expect, it } from "@effect/vitest"
import { Array as Arr, Record as Rec } from "effect"
import { Base } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import type { EncodedRunnerPlay, EncodedOutcome } from "../support/encoded.ts"
import { complete, ledgerOf, projected } from "../support/export.ts"
import {
  balk, between, home, play, reached, thrown, walk,
} from "../support/plays.ts"

const { First, Second, Third } = Base.enums
const results = BatterResult.enums
const { Catcher, LeftField } = FieldingPosition.enums
type Outcomes = EncodedRunnerPlay["runners"]
type Advance = readonly [Base, EncodedOutcome]
type Ending = (
  batter: string, runners: Outcomes,
) => ReadonlyArray<EncodedGameEvent>

const toSecond: Advance = [First, reached(Second)]
const toThird: Advance = [Second, reached(Third)]
const toHome: Advance = [Third, home()]
const upOne = [toSecond, toThird, toHome]
const upTwo: ReadonlyArray<Advance> = [
  [First, reached(Third)], [Second, home()], toHome,
]
const allHome: ReadonlyArray<Advance> = [
  [First, home()], [Second, home()], toHome,
]

const onFirst = walk("d1")
const onThird = play(results.Triple, "d1")
const occupancies = [
  { prefix: [onFirst], batter: "d2", occupied: [First], forced: [First] },
  { prefix: [play(results.Double, "d1")], batter: "d2", occupied: [Second],
    forced: Arr.empty<Base>() },
  { prefix: [onThird], batter: "d2", occupied: [Third],
    forced: Arr.empty<Base>() },
  { prefix: [onFirst, walk("d2")], batter: "d3", occupied: [First, Second],
    forced: [First, Second] },
  { prefix: [onThird, play(results.Single, "d2")], batter: "d3",
    occupied: [First, Third], forced: [First] },
  { prefix: [onThird, play(results.Double, "d2")], batter: "d3",
    occupied: [Second, Third], forced: Arr.empty<Base>() },
  { prefix: [onFirst, walk("d2"), walk("d3")], batter: "d4",
    occupied: [First, Second, Third], forced: [First, Second, Third] },
]

const batterEnding = (
  result: BatterResult, fielders: ReadonlyArray<FieldingPosition> = Arr.empty(),
  marks: ReadonlyArray<PlayMark> = Arr.empty(),
): Ending => (batter, runners) =>
  [play(result, batter, { runners, fielders, marks })]

const intentionalBall = thrown(PitchOutcome.enums.IntentionalBall)
const pitchedWalk: Ending = (batter, runners) => [
  intentionalBall, intentionalBall, intentionalBall, intentionalBall,
  play(results.IntentionalWalk, batter, { runners }),
]

const cases: ReadonlyArray<{
  readonly name: string
  readonly ending: Ending
  readonly advances: ReadonlyArray<Advance>
  readonly forceOnly: boolean
  readonly comparisons: number
}> = [
  { name: "ordinary walk", ending: batterEnding(results.Walk), advances: upOne,
    forceOnly: true, comparisons: 19 },
  { name: "pitched intentional walk", ending: pitchedWalk,
    advances: upOne, forceOnly: true, comparisons: 19 },
  { name: "signaled intentional walk",
    ending: batterEnding(results.IntentionalWalkSignaled),
    advances: upOne, forceOnly: true, comparisons: 19 },
  { name: "hit by pitch", ending: batterEnding(results.HitByPitch),
    advances: upOne, forceOnly: true, comparisons: 19 },
  { name: "catcher's interference",
    ending: batterEnding(results.CatchersInterference, [Catcher]),
    advances: upOne, forceOnly: true, comparisons: 19 },
  { name: "ground-rule double", ending: batterEnding(results.GroundRuleDouble),
    advances: upTwo, forceOnly: false, comparisons: 26 },
  { name: "home run", ending: batterEnding(results.HomeRun), advances: allHome,
    forceOnly: false, comparisons: 26 },
  { name: "inside-the-park home run", ending: batterEnding(results.HomeRun,
    [LeftField], [PlayMark.enums.InsideTheParkHomeRun]),
    advances: allHome, forceOnly: false, comparisons: 26 },
  { name: "balk between pitches",
    ending: (_, runners) => [between([balk], runners)],
    advances: upOne, forceOnly: false, comparisons: 26 },
]

/** Each subset appears once, including the one that states no advance. */
const subsets = (advances: ReadonlyArray<Advance>) => {
  const addToEach = (
    prior: ReadonlyArray<Outcomes>, [origin, outcome]: Advance,
  ) => [
    ...prior, ...prior.map((runners) => ({ ...runners, [origin]: outcome })),
  ]
  return advances.reduce(addToEach, [Rec.empty()])
}

const completeText = (events: ReadonlyArray<EncodedGameEvent>) => {
  const result = projected(ledgerOf(...events))
  complete(result)
  return result.text
}

it.each(cases)("exports every subset of stated advances identically for $name",
  ({ advances, ending, forceOnly, comparisons }) => {
    let compared = 0
    for (const { prefix, batter, occupied, forced } of occupancies) {
      const moving = forceOnly ? forced : occupied
      const implicit = completeText([...prefix, ...ending(batter, Rec.empty())])
      for (const runners of subsets(advances.filter(([origin]) =>
        moving.includes(origin)))) {
        const stated = completeText([...prefix, ...ending(batter, runners)])
        expect(stated).toBe(implicit)
        compared += 1
      }
    }
    expect(compared).toBe(comparisons)
  })

it("compares 199 subsets across all plays", () => {
  expect(cases.reduce((total, each) => total + each.comparisons, 0)).toBe(199)
})
