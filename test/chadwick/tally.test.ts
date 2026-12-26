import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { addCreditExamples } from "../../tools/chadwick/credit-check.ts"
import { outcomesFor } from "../../tools/chadwick/outcomes.ts"
import { newPitches, pitchItems } from "../../tools/chadwick/pitches.ts"
import { applyPitches, applyPlay } from "../../tools/chadwick/play.ts"
import { Untranslated } from "../../tools/chadwick/problem.ts"
import { emptyTally, tallySum, totalTallies } from "../../tools/chadwick/tally.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import { row } from "./fixtures.ts"
import { withRunners } from "./text-fixtures.ts"

const outReadings = {
  forceRemovedAtOutFalse: 1, "readFallback:location": 1, runnerOutAtNextBase: 1,
}

const refusal = (detail: string) => Result.fail(new Untranslated({ detail }))

it("keeps counts through the first refused runner and through applyPlay", () => {
  const { replay, cursor, before } = withRunners([3, 2, 1], 0)
  const input = { ...before, RUN1_DEST_ID: "0", RUN2_DEST_ID: "7",
    RUN3_DEST_ID: "0", BAT_DEST_ID: "0", PITCH_SEQ_TX: "X" }
  expect(outcomesFor(input, "8", true)).toEqual({
    value: refusal("destination:7"), tally: outReadings,
  })
  const played = applyPlay(replay, cursor, input, "8")
  expect(played.problem)
    .toMatchObject({ value: { kind: "rowNotTranslated:destination:7" } })
  expect(played.tally).toEqual({
    "read:pitchExtension": 1, "read:pitchItem:X": 1, ...outReadings,
  })
})

it("keeps translation readings on batter refusal and skips credit audit", () => {
  const input = row({ EVENT_CD: "21", BASE1_RUN_ID: "v9",
    RUN1_DEST_ID: "0", BAT_DEST_ID: "7" })
  expect(translate(input, "DGR", false)).toEqual({
    value: refusal("destination:7"), tally: { "read:DGR": 1, ...outReadings },
    examples: {},
  })
})

it("counts throw markers across the whole pitch suffix before any refusal", () => {
  const refused = { value: refusal("pitch:Z"), tally: { runnerGoingBeforeThrow: 1 } }
  expect(pitchItems("C>1Z")).toEqual(refused)
  expect(newPitches("B", "B>1Z")).toEqual(refused)
  expect(pitchItems("Z>+1>2")).toEqual({
    value: refusal("pitch:Z"), tally: { runnerGoingBeforeThrow: 2 },
  })
  const { replay, cursor } = withRunners([], 0)
  const played = applyPitches(replay, cursor, "Z>+1>2", undefined)
  expect(played.problem)
    .toMatchObject({ value: { kind: "rowNotTranslated:pitch:Z" } })
  expect(played.tally).toEqual({ runnerGoingBeforeThrow: 2 })
})

const pitch = (outcome: PitchOutcome, catcherBlocked = false, runnerGoing = false) =>
  ({ _tag: GameEventKind.enums.Pitch, outcome, catcherBlocked, runnerGoing,
    divergence: Option.none() })
const pickoff = (byCatcher: boolean) => ({
  _tag: GameEventKind.enums.PickoffThrow, base: Base.enums.First, byCatcher,
})

it("carries pitch and throw markers independently and reports bad letters first", () => {
  const ball = PitchOutcome.enums.Ball
  expect(pitchItems("*1C")).toEqual({ tally: {}, value: Result.succeed([
    pickoff(false), pitch(PitchOutcome.enums.CalledStrike, true),
  ]) })
  expect(pitchItems("+B1")).toEqual({ tally: {}, value: Result.succeed([
    pitch(ball), pickoff(true),
  ]) })
  expect(pitchItems(">>1B")).toEqual({
    tally: { runnerGoingBeforeThrow: 1 },
    value: Result.succeed([pickoff(false), pitch(ball, false, true)]),
  })
  expect(pitchItems(">>1")).toEqual({
    tally: { runnerGoingBeforeThrow: 1 }, value: refusal("danglingPitchMarker"),
  })
  expect(pitchItems("*Z")).toEqual({ tally: {}, value: refusal("pitch:Z") })
})

it("keeps the order in which a play's readings and credits were counted", () => {
  const input = row({ EVENT_CD: "21", OUTS_CT: "2", BASE1_RUN_ID: "v8",
    BASE3_RUN_ID: "v9", RUN1_DEST_ID: "0", RUN3_DEST_ID: "4",
    BAT_DEST_ID: "2", EVENT_RUNS_CT: "0" })
  const { tally } = translate(input, "DGR", false)
  expect(Object.keys(tally)).toEqual([
    "read:DGR", "forceRemovedAtOutFalse", "readFallback:location",
    "runnerOutAtNextBase", "crossingOrder", "readFallback:order", "order",
    "creditsAgree",
  ])
})

it("combines a play's examples without changing the earlier record or list", () => {
  const previous = { creditsDiffer: ["earlier"] }
  expect(addCreditExamples(previous, { creditsDiffer: ["later"], assists: ["new"] }))
    .toEqual({ creditsDiffer: ["earlier", "later"], assists: ["new"] })
  expect(previous).toEqual({ creditsDiffer: ["earlier"] })
})

it("combines a play's tally without changing the earlier record", () => {
  const counts = { creditsDiffer: 1 }
  expect(tallySum.combine(counts, { creditsDiffer: 1, assists: 1 }))
    .toEqual({ creditsDiffer: 2, assists: 1 })
  expect(counts).toEqual({ creditsDiffer: 1 })
})

it("totals shared names in the order they first appear across tallies", () => {
  const total = totalTallies([
    { skip: 2, reading: 1 },
    { reading: 3, crossingOrder: 1 },
    { finish: 1, skip: 5, reading: 2 },
  ])
  expect(Object.entries(total)).toEqual([
    ["skip", 7], ["reading", 6], ["crossingOrder", 1], ["finish", 1],
  ])
})

it("returns an empty tally when there are no tallies", () => {
  expect(totalTallies([])).toEqual(emptyTally)
})

it("keeps only the old reading's out counts when the cause preview refuses", () => {
  const input = row({ EVENT_CD: "4", BASE1_RUN_ID: "v7", BASE2_RUN_ID: "v8",
    BASE3_RUN_ID: "v9", RUN1_SB_FL: "T", WP_FL: "T", RUN1_DEST_ID: "2",
    RUN2_DEST_ID: "0", RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1" })
  const translated = translate(input, "SB2.3-H(WP)", false,
    () => refusal("previewRefused"))
  expect(Result.isSuccess(translated.value)).toBe(true)
  expect(translated.tally).toEqual({
    "read:advance:WP": 1, ...outReadings, advanceCauseKept: 1, creditsAgree: 1,
  })
})
