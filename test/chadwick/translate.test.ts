import { expect, it } from "@effect/vitest"
import { Array as Arr, Result } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { BatterResult, BattedBallType, PlayMark, RunnerPlayKind,
  RunnerPlayTiming, RunMark } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { tallySum } from "../../tools/chadwick/tally.ts"
import { outcomesFor } from "../../tools/chadwick/outcomes.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import { expectEvent, row } from "./fixtures.ts"

const bat = BatterResult.enums
const runner = RunnerPlayKind.enums
const origins = RunnerOrigin.enums
const destinations = DestinationKind.enums
const outAt = (at: PlateBase) => ({ _tag: destinations.Out, at, credits: [] })
const reachedAt = (base: Base) =>
  ({ _tag: destinations.Reached, base, credits: [] })
const crossed = { _tag: destinations.Home, credits: [] }

const batterCases = [
  { code: "2", text: "63", result: bat.FieldedOut, dest: "0",
    fielders: [FieldingPosition.enums.Shortstop,
      FieldingPosition.enums.FirstBase],
    outcome: outAt(PlateBase.enums.First) },
  { code: "3", text: "K", result: bat.Strikeout, dest: "0",
    outcome: outAt(PlateBase.enums.First) },
  { code: "13", text: "FLE", result: bat.FoulFlyError, dest: "0",
    outcome: undefined },
  { code: "14", text: "W", result: bat.Walk, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "15", text: "IW", result: bat.IntentionalWalk, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "16", text: "HP", result: bat.HitByPitch, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "17", text: "C", result: bat.CatchersInterference, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "18", text: "E", result: bat.ReachedOnError, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "19", text: "FC", result: bat.FieldersChoice, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "20", text: "S", result: bat.Single, dest: "1",
    outcome: reachedAt(Base.enums.First) },
  { code: "21", text: "D", result: bat.Double, dest: "2",
    outcome: reachedAt(Base.enums.Second) },
  { code: "22", text: "T", result: bat.Triple, dest: "3",
    outcome: reachedAt(Base.enums.Third) },
  { code: "23", text: "HR", result: bat.HomeRun, dest: "4",
    outcome: crossed },
  { code: "21", text: "DGR", result: bat.GroundRuleDouble, dest: "2",
    outcome: reachedAt(Base.enums.Second) },
]

it.each(batterCases)("translates batter code $code $text", (item) => {
  expectEvent(row({ EVENT_CD: item.code, BAT_DEST_ID: item.dest }), item.text, {
    _tag: GameEventKind.enums.BatterPlay, result: item.result,
    assertedBatter: "v1", fielders: item.fielders ?? Arr.empty(),
    alongside: [], marks: [],
    runners: item.outcome === undefined ? {} :
      { [origins.Batter]: item.outcome },
  })
})

const runnerCases = [
  { code: "4", text: "SB2", kind: runner.StolenBase, flag: "RUN1_SB_FL",
    target: Base.enums.Second, dest: "2",
    outcome: reachedAt(Base.enums.Second) },
  { code: "5", text: "DI", kind: runner.DefensiveIndifference, flag: "",
    target: undefined, dest: "2", outcome: reachedAt(Base.enums.Second) },
  { code: "6", text: "CS2", kind: runner.CaughtStealing, flag: "RUN1_CS_FL",
    target: Base.enums.Second, dest: "0",
    outcome: outAt(PlateBase.enums.Second) },
  { code: "8", text: "PO1", kind: runner.Pickoff, flag: "RUN1_PK_FL",
    target: Base.enums.First, dest: "0",
    outcome: outAt(PlateBase.enums.First) },
  { code: "8", text: "POCS2", kind: runner.PickoffCaughtStealing,
    flag: "RUN1_PK_FL", target: Base.enums.Second, dest: "0",
    outcome: outAt(PlateBase.enums.Second) },
  { code: "9", text: "WP", kind: runner.WildPitch, flag: "",
    target: undefined, dest: "2", outcome: reachedAt(Base.enums.Second) },
  { code: "10", text: "PB", kind: runner.PassedBall, flag: "",
    target: undefined, dest: "2", outcome: reachedAt(Base.enums.Second) },
  { code: "11", text: "BK", kind: runner.Balk, flag: "",
    target: undefined, dest: "2", outcome: reachedAt(Base.enums.Second) },
  { code: "12", text: "OA", kind: runner.OtherAdvance, flag: "",
    target: undefined, dest: "2", outcome: reachedAt(Base.enums.Second) },
]

it.each(runnerCases)("translates runner code $code $text", (item) => {
  expectEvent(row({ EVENT_CD: item.code, BASE1_RUN_ID: "v9",
    RUN1_DEST_ID: item.dest, [item.flag]: "T" }), item.text, {
    _tag: GameEventKind.enums.RunnerPlay,
    timing: RunnerPlayTiming.enums.BetweenPitches,
    parts: [{ _tag: item.kind, fielders: [],
      ...(item.target === undefined ? {} : { base: item.target }) }],
    runners: { [origins.First]: item.outcome },
  })
})

it("reads the signaled walk and the full batter play description", () => {
  expectEvent(row({ EVENT_CD: "15", PITCH_SEQ_TX: "VVVV",
    BAT_DEST_ID: "1", FLD_CD: "2", BATTEDBALL_CD: "G",
    WP_FL: "T", SF_FL: "T", DP_FL: "T", TP_FL: "T", SH_FL: "T" }), "IW", {
    _tag: GameEventKind.enums.BatterPlay, result: bat.IntentionalWalkSignaled,
    assertedBatter: "v1", fielders: [],
    battedBall: { type: BattedBallType.enums.Ground },
    alongside: [{ _tag: runner.WildPitch, fielders: [] }],
    marks: [PlayMark.enums.DoublePlay, PlayMark.enums.TriplePlay,
      PlayMark.enums.SacrificeFly, PlayMark.enums.SacrificeHit],
    runners: { [origins.Batter]: reachedAt(Base.enums.First) },
  })
})

it("names an unknown code", () => {
  expect(translate(row({ EVENT_CD: "7" }), "", false).value)
    .toMatchObject({ failure: { detail: "eventCode:7" } })
})

it("names an unsupported combination", () => {
  expect(translate(row({ WP_FL: "T", PB_FL: "T" }), "", false).value)
    .toMatchObject({ failure: { detail: "wildPitchAndPassedBall" } })
})

it("reads multiple runner parts and on-pitch timing", () => {
  expectEvent(row({ EVENT_CD: "4", BASE1_RUN_ID: "v8", BASE2_RUN_ID: "v9",
    RUN1_SB_FL: "T", RUN2_SB_FL: "T", RUN1_DEST_ID: "2", RUN2_DEST_ID: "3",
  }), "SB3;SB2", {
    _tag: GameEventKind.enums.RunnerPlay,
    timing: RunnerPlayTiming.enums.OnPitch,
    parts: [
      { _tag: runner.StolenBase, base: Base.enums.Second, fielders: [] },
      { _tag: runner.StolenBase, base: Base.enums.Third, fielders: [] },
    ],
    runners: {
      [origins.First]: reachedAt(Base.enums.Second),
      [origins.Second]: reachedAt(Base.enums.Third),
    },
  }, true)
})

it("reads a passed ball alongside a strikeout", () => {
  expectEvent(row({ EVENT_CD: "3", PB_FL: "T" }), "K+PB", {
    _tag: GameEventKind.enums.BatterPlay, result: bat.Strikeout,
    assertedBatter: "v1", fielders: [], marks: [],
    alongside: [{ _tag: runner.PassedBall, fielders: [] }],
    runners: { [origins.Batter]: outAt(PlateBase.enums.First) },
  })
})

const destinationCases = [
  ["0", outAt(PlateBase.enums.Second)],
  ["1", reachedAt(Base.enums.First)],
  ["2", reachedAt(Base.enums.Second)],
  ["3", reachedAt(Base.enums.Third)],
  ["4", crossed],
  ["5", { ...crossed, runMark: RunMark.enums.Unearned }],
  ["6", { ...crossed, runMark: RunMark.enums.TeamUnearned }],
] satisfies ReadonlyArray<readonly [string, object]>

it.each(destinationCases)("reads destination %s only on occupied bases",
  (code, outcome) => {
    const input = row({ RUN1_DEST_ID: code, BASE1_RUN_ID: "v9" })
    expect(outcomesFor(input, "", false).value).toEqual(Result.succeed({
      [origins.First]: outcome,
    }))
    const empty = outcomesFor({ ...input, BASE1_RUN_ID: "" }, "", false).value
    if (code === "0") expect(empty).toEqual(Result.succeed({}))
    else expect(empty).toMatchObject({
      failure: { detail: "destinationOnEmptyBase:RUN1_DEST_ID" },
    })
  })

it("counts each out-location inference by name, twice", () => {
  const cases = [
    row(), row({ EVENT_CD: "20" }),
    row({ BASE1_RUN_ID: "v9", BASE2_FORCE_FL: "T" }),
    row({ BASE1_RUN_ID: "v9", RUN1_CS_FL: "T" }),
    row({ BASE1_RUN_ID: "v9", RUN1_PK_FL: "T" }),
    row({ BASE1_RUN_ID: "v9" }),
  ]
  const counts = tallySum.combineAll([...cases, ...cases].map((input) =>
    outcomesFor(input, "", true).tally))
  expect(counts).toEqual({
    batterOutAtFirst: 10, outAfterHit: 2, forceOutBase: 2,
    stealOutBase: 2, pickoffOutBase: 2, runnerOutAtNextBase: 2,
    forceRemovedAtOutFalse: 20,
    "readFallback:location": 20,
  })
})

it("infers order with counted crossings before outs", () => {
  const input = row({ OUTS_CT: "2", BASE3_RUN_ID: "v9",
    RUN3_DEST_ID: "4", EVENT_RUNS_CT: "0" })
  const first = outcomesFor(input, "", true)
  expect(first.value).toEqual(Result.succeed({
    [origins.Batter]: { ...outAt(PlateBase.enums.First), order: 1 },
    [origins.Third]: { ...crossed, order: 2 },
  }))
  expect(first.tally.order).toBe(1)
  const counted = row({ OUTS_CT: "2", EVENT_CD: "20", BAT_DEST_ID: "1",
    BASE1_RUN_ID: "v7", BASE2_RUN_ID: "v8", BASE3_RUN_ID: "v9",
    RUN1_DEST_ID: "0", RUN2_DEST_ID: "4", RUN3_DEST_ID: "4",
    EVENT_RUNS_CT: "1" })
  const second = outcomesFor(counted, "", true)
  expect(second.value).toEqual(Result.succeed({
    [origins.Batter]: reachedAt(Base.enums.First),
    [origins.First]: { ...outAt(PlateBase.enums.Second), order: 2 },
    [origins.Second]: { ...crossed, order: 3 },
    [origins.Third]: { ...crossed, order: 1 },
  }))
  expect(tallySum.combine(first.tally, second.tally).order).toBe(2)
})
