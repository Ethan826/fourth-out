import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { atBatWentOn } from "../../src/features/result-pitches.ts"
import { RunnersOnOneBase } from "../../src/features/step.ts"
import { historyOf, raw } from "../support/batter-moves.ts"
import { B } from "../support/decisions.ts"
import { recordEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import {
  ball, between, caughtStealing, comment, home, onPitch, out, pickoff, play, reached,
  strike, strikeout, stolenBase, walk, wildPitch,
} from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { B as Batter, First, Second, Third, marks, results } from "./click-fixtures.ts"
import { correctedTo, expectWrite, retracted, single } from "./result-menu-fixtures.ts"

const steal = stolenBase(Second)
const caught = caughtStealing(Second)
const picked = pickoff(First)

it.each([
  ["steal after a pitch in another act", [strike, strike, strike], steal, onPitch([steal]), []],
  ["caught stealing after strike three", [strike, strike, strike], caught, onPitch([caught]), [marks.DoublePlay]],
  ["steal with no pitch", [], steal, between([steal]), []],
  ["pickoff after strike three", [strike, strike, strike], picked, between([picked]), []],
] as const)("continues the at-bat while keeping %s", (_, pitches, part, expected, playMarks) => {
  const head = `${String(pitches.length + 2)}@A`
  const named = `${String(pitches.length + 3)}@A`
  const entries = historyOf(single, ...pitches, strikeout("d2", { alongside: [part], marks: playMarks }))
  expect(entries.at(-1)?.parents).toEqual([ref(head)])
  expectWrite(entries, atBatWentOn(entries, B, ref(named)),
    correctedTo(`${String(pitches.length + 4)}@B`, named, named, expected))
})

it("keeps ordered parts and both outcomes, between pitches if either part is", () => {
  const parts = [stolenBase(Third), picked] as const
  const runners = { [Second]: reached(Third), [First]: out(First) }
  const entries = [...historyOf(single, singleSecond(), strike, strike),
    raw(recordEntry("6@A", "5@A", "5@A", strike,
      strikeout("d3", { alongside: parts, runners })))]
  expectWrite(entries, atBatWentOn(entries, B, ref("6@A")),
    correctedTo("7@B", "6@A", "6@A", strike, between(parts, runners)))
})

it("drops a wild pitch that moved only the batter and keeps one that moved a runner", () => {
  const bare = historyOf(strikeout("d1", {
    alongside: [wildPitch], runners: { [Batter]: reached(First) },
  }))
  expectWrite(bare, atBatWentOn(bare, B, ref("2@A")), retracted("3@B", "2@A", "2@A"))
  const runners = { [Second]: reached(Third) }
  const advanced = historyOf(play(results.Double, "d1"), strikeout("d2", {
    alongside: [wildPitch], runners: { [Batter]: reached(First), ...runners },
  }))
  expectWrite(advanced, atBatWentOn(advanced, B, ref("3@A")),
    correctedTo("4@B", "3@A", "3@A", between([wildPitch], runners)))
})

it("preserves a run and an out in order and numbers them from one", () => {
  const entries = historyOf(play(results.Triple, "d1"), play(results.Single, "d2"), strikeout("d3", {
    alongside: [caught], runners: {
      [Batter]: out(First, { order: 1 }), [Third]: home(2), [First]: out(Second, { order: 3 }),
    },
  }))
  expectWrite(entries, atBatWentOn(entries, B, ref("4@A")),
    correctedTo("5@B", "4@A", "4@A", between([caught], {
      [Third]: home(1), [First]: out(Second, { order: 2 }),
    })))
})

it("keeps the runner's out, removing the force flag from the walk", () => {
  const entries = historyOf(single, walk("d2", {
    alongside: [caught], runners: { [First]: out(Second, { forceRemovedAtOut: true }) },
  }))
  expectWrite(entries, atBatWentOn(entries, B, ref("3@A")),
    correctedTo("4@B", "3@A", "3@A", between([caught], { [First]: out(Second) })))
})

it("returns the step's recorded reference when the walk's award was needed", () => {
  const entries = historyOf(single, singleSecond(), play(results.Single, "d3", {
    runners: { [First]: reached(Second), [Second]: reached(Third) },
  }),
    walk("d4", { alongside: [stolenBase(Third)] }))
  const active = correctedTo("6@B", "5@A", "5@A", walk("d4", { alongside: [stolenBase(Third)] }))
  expect(atBatWentOn([...entries, active], B, ref("5@A"))).toEqual(Result.fail(
    new RunnersOnOneBase({ event: eventRef("5@A#0 (6@B)"), base: Third, origins: [Second, Third] })))
})

it("keeps the pitch before strike three and the comment when backing out", () => {
  const entries = [...historyOf(strike, strike),
    raw(recordEntry("4@A", "3@A", "3@A", ball, strike, strikeout("d1"),
      comment("kept")))]
  expectWrite(entries, atBatWentOn(entries, B, ref("4@A")),
    correctedTo("5@B", "4@A", "4@A", ball, strike, comment("kept")))
})

const singleSecond = () => play(results.Single, "d2", {
  runners: { [First]: reached(Second) },
})
