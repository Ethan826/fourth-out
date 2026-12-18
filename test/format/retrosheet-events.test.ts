import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, PlateBase } from "../../src/domain/bases.ts"
import {
  BattedBallType, BatterResult, PlayMark, RunnerPlayKind,
} from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventField } from "../../src/format/retrosheet/index.ts"
import { batterPlay, type EncodedPart } from "../support/encoded.ts"
import { between, stolenBase, wildPitch } from "../support/plays.ts"
import { readPlay } from "./retrosheet-fixtures.ts"

const results = BatterResult.enums
const positions = FieldingPosition.enums
const kinds = RunnerPlayKind.enums
const marks = PlayMark.enums
const bases = Base.enums

const batterCases = [
  { result: results.FieldedOut, fielders: [positions.Shortstop,
    positions.FirstBase], expected: "63" },
  { result: results.Strikeout, fielders: [], expected: "K" },
  { result: results.Strikeout, fielders: [positions.Catcher,
    positions.FirstBase], expected: "K23" },
  { result: results.Single, fielders: [], expected: "S" },
  { result: results.Single, fielders: [positions.RightField], expected: "S9" },
  { result: results.Double, fielders: [], expected: "D" },
  { result: results.Double, fielders: [positions.CenterField], expected: "D8" },
  { result: results.Triple, fielders: [], expected: "T" },
  { result: results.Triple, fielders: [positions.LeftField], expected: "T7" },
  { result: results.HomeRun, fielders: [], expected: "HR" },
  { result: results.GroundRuleDouble, fielders: [], expected: "DGR" },
  { result: results.Walk, fielders: [], expected: "W" },
  { result: results.IntentionalWalk, fielders: [], expected: "IW" },
  { result: results.IntentionalWalkSignaled, fielders: [], expected: "IW" },
  { result: results.HitByPitch, fielders: [], expected: "HP" },
  { result: results.ReachedOnError, fielders: [positions.ThirdBase],
    expected: "E5" },
  { result: results.FieldersChoice, fielders: [], expected: "FC" },
  { result: results.FieldersChoice, fielders: [positions.Shortstop],
    expected: "FC6" },
  { result: results.CatchersInterference, fielders: [positions.Catcher],
    expected: "C/E2" },
  { result: results.CatchersInterference, fielders: [positions.FirstBase],
    expected: "C/E3" },
  { result: results.FoulFlyError, fielders: [positions.LeftField],
    expected: "FLE7" },
]

it("covers every batter result", () => {
  expect([...new Set(batterCases.map(({ result }) => result))].sort())
    .toEqual(Object.values(results).sort())
})

it.each(batterCases)("writes $expected", ({ result, fielders, expected }) => {
  const play = readPlay(batterPlay(result, "h1", { fielders }))
  expect(encodeEventField(play)).toEqual(Result.succeed(expected))
})

it.each([
  results.FieldedOut, results.ReachedOnError, results.FoulFlyError,
])("refuses %s without a fielder", (result) => {
  expect(encodeEventField(readPlay(batterPlay(result, "h1"))))
    .toMatchObject({ failure: {
      _tag: "MissingBatterFielder", recordIndex: 0, field: "play.fielders",
      reason: "This batter result needs a fielder",
    } })
})

it.each([
  { fielders: [] }, { fielders: [positions.Catcher, positions.FirstBase] },
])("refuses interference with fielders $fielders", ({ fielders }) => {
    const play = batterPlay(results.CatchersInterference, "h1", { fielders })
    expect(encodeEventField(readPlay(play))).toMatchObject({ failure: {
      _tag: "InterferenceFielderCount", recordIndex: 0, field: "play.fielders",
      reason: "Interference needs exactly one fielder",
    } })
})

it.each([results.ReachedOnError, results.FoulFlyError])(
  "refuses multiple fielders on %s", (result) => {
    const play = batterPlay(result, "h1", {
      fielders: [positions.Shortstop, positions.FirstBase],
    })
    expect(encodeEventField(readPlay(play))).toMatchObject({ failure: {
      _tag: "MultipleErrorFielders", recordIndex: 0, field: "play.fielders",
      reason: "An error needs exactly one fielder",
    } })
  },
)

it.each([
  results.Walk, results.IntentionalWalk, results.IntentionalWalkSignaled,
  results.HitByPitch,
])("refuses fielders on %s", (result) => {
  const play = batterPlay(result, "h1", { fielders: [positions.Catcher] })
  expect(encodeEventField(readPlay(play), 2)).toMatchObject({ failure: {
    _tag: "UnexpectedBatterFielders", recordIndex: 2, field: "play.fielders",
    reason: "This batter result has no fielder syntax",
  } })
})

const parts: ReadonlyArray<{ part: EncodedPart; expected: string }> = [
  { part: stolenBase(bases.Second), expected: "SB2" },
  { part: stolenBase(bases.Third), expected: "SB3" },
  { part: stolenBase(PlateBase.enums.HomePlate), expected: "SBH" },
  { part: { _tag: kinds.CaughtStealing, base: bases.Second,
    fielders: [positions.Catcher, positions.SecondBase] },
  expected: "CS2(24)" },
  { part: { _tag: kinds.PickoffCaughtStealing, base: PlateBase.enums.HomePlate,
    fielders: [positions.Pitcher, positions.FirstBase, positions.Shortstop,
      positions.Catcher] }, expected: "POCSH(1362)" },
  { part: { _tag: kinds.Pickoff, base: bases.First,
    fielders: [positions.Pitcher, positions.FirstBase] }, expected: "PO1(13)" },
  { part: { _tag: kinds.Pickoff, base: bases.Second,
    fielders: [positions.Pitcher, positions.SecondBase] },
  expected: "PO2(14)" },
  { part: { _tag: kinds.Pickoff, base: bases.Third,
    fielders: [positions.Pitcher, positions.ThirdBase] }, expected: "PO3(15)" },
  { part: wildPitch, expected: "WP" },
  { part: { _tag: kinds.PassedBall, fielders: [] }, expected: "PB" },
  { part: { _tag: kinds.Balk, fielders: [] }, expected: "BK" },
  { part: { _tag: kinds.DefensiveIndifference, fielders: [] }, expected: "DI" },
  { part: { _tag: kinds.OtherAdvance, fielders: [] }, expected: "OA" },
]

it.each(parts)("writes $expected", ({ part, expected }) => {
  expect(encodeEventField(readPlay(between([part]))))
    .toEqual(Result.succeed(expected))
})

it.each<EncodedPart>([
  { _tag: kinds.CaughtStealing, base: bases.Second, fielders: [] },
  { _tag: kinds.Pickoff, base: bases.First, fielders: [] },
  { _tag: kinds.PickoffCaughtStealing, base: bases.Third, fielders: [] },
])("refuses $_tag without fielders as a part or alongside", (part) => {
  const failure = {
    _tag: "MissingRunnerFielders", recordIndex: 2,
    reason: "This runner part needs a fielder",
  }
  expect(encodeEventField(readPlay(between([part])), 2)).toMatchObject({
    failure: { ...failure, field: "play.parts[0].fielders" },
  })
  const play = batterPlay(results.Strikeout, "h1", { alongside: [part] })
  expect(encodeEventField(readPlay(play), 2)).toMatchObject({
    failure: { ...failure, field: "play.alongside[0].fielders" },
  })
})

it.each([
  stolenBase(bases.Second), wildPitch,
  { _tag: kinds.PassedBall, fielders: [] },
  { _tag: kinds.Balk, fielders: [] },
  { _tag: kinds.DefensiveIndifference, fielders: [] },
  { _tag: kinds.OtherAdvance, fielders: [] },
])("refuses fielders on $_tag", (part) => {
  const play = readPlay(between([{ ...part, fielders: [positions.Catcher] }]))
  expect(encodeEventField(play)).toMatchObject({ failure: {
    _tag: "UnexpectedRunnerFielders", recordIndex: 0,
    field: "play.parts[0].fielders",
    reason: "This runner part has no fielder syntax",
  } })
})

const doubleSteal = [stolenBase(bases.Third), stolenBase(bases.Second)] as const
it("writes two runner parts in order", () => {
  expect(encodeEventField(readPlay(between(doubleSteal))))
    .toEqual(Result.succeed("SB3;SB2"))
})

it.each([
  { result: results.Strikeout, alongside: [stolenBase(bases.Second)],
    expected: "K+SB2" },
  { result: results.Walk, alongside: [wildPitch], expected: "W+WP" },
  { result: results.Strikeout, alongside: [{
    _tag: kinds.CaughtStealing, base: bases.Second,
    fielders: [positions.Catcher, positions.SecondBase],
  }], expected: "K+CS2(24)" },
  { result: results.Strikeout, alongside: doubleSteal, expected: "K+SB3;SB2" },
])("writes $expected", ({ result, alongside, expected }) => {
  expect(encodeEventField(readPlay(batterPlay(result, "h1", { alongside }))))
    .toEqual(Result.succeed(expected))
})

it("writes marks in table order regardless of insertion order", () => {
  const all = [
    marks.ForceOut, marks.DoublePlay, marks.GroundedIntoDoublePlay,
    marks.LinedIntoDoublePlay, marks.TriplePlay, marks.SacrificeFly,
    marks.SacrificeHit, marks.Interference, marks.Obstruction,
    marks.InsideTheParkHomeRun, marks.Throw,
  ]
  const expected = "S/G6/FO/DP/GDP/LDP/TP/SF/SH/INT/OBS/IPHR/TH"
  for (const order of [all, [...all].reverse()]) {
    const play = batterPlay(results.Single, "h1", {
      marks: order,
      battedBall: { type: BattedBallType.enums.Ground, location: "6" },
    })
    expect(encodeEventField(readPlay(play))).toEqual(Result.succeed(expected))
  }
})

it.each([
  { battedBall: { type: BattedBallType.enums.Ground }, expected: "S/G" },
  { battedBall: { type: BattedBallType.enums.Line }, expected: "S/L" },
  { battedBall: { type: BattedBallType.enums.Pop }, expected: "S/P" },
  { battedBall: { type: BattedBallType.enums.Fly }, expected: "S/F" },
  { battedBall: { type: BattedBallType.enums.GroundBunt }, expected: "S/BG" },
  { battedBall: { type: BattedBallType.enums.PopBunt }, expected: "S/BP" },
  { battedBall: { type: BattedBallType.enums.LineBunt }, expected: "S/BL" },
  { battedBall: { location: "78" }, expected: "S/78" },
  { battedBall: { type: BattedBallType.enums.Line, location: "7LD+" },
    expected: "S/L7LD+" },
  { battedBall: { type: BattedBallType.enums.Ground, location: "56-" },
    expected: "S/G56-" },
  { battedBall: { location: "LF" }, expected: "S/LF" },
])("writes $expected", ({ battedBall, expected }) => {
  const play = batterPlay(results.Single, "h1", { battedBall })
  expect(encodeEventField(readPlay(play))).toEqual(Result.succeed(expected))
})
