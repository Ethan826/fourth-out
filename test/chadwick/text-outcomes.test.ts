import { expect, it } from "@effect/vitest"
import { Array as Arr, Option, Record as Rec, String as Str } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult, BattedBallType, PlayMark, RunnerPlayKind,
  RunnerPlayTiming } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { applyPlay } from "../../tools/chadwick/play.ts"
import { expectEvent, row } from "./fixtures.ts"
import { expectEquivalent, expectRunnerState } from "./cause-fixtures.ts"
import { positionCodes } from "../../tools/chadwick/columns.ts"
import { withRunners } from "./text-fixtures.ts"

const bases = PlateBase.enums
const origins = RunnerOrigin.enums
const kind = DestinationKind.enums
const bat = BatterResult.enums
const runner = RunnerPlayKind.enums
const reached = (base: string) => ({ _tag: kind.Reached, base, credits: [] })
const out = (at: PlateBase) => ({ _tag: kind.Out, at, credits: [] })
const cross = { _tag: kind.Home, credits: [] }
const batterPlay = (id: string | undefined, result: BatterResult) => ({
  _tag: GameEventKind.enums.BatterPlay, result, assertedBatter: id,
  fielders: [], marks: [], alongside: [],
})
const runnerPlay = { _tag: GameEventKind.enums.RunnerPlay,
  timing: RunnerPlayTiming.enums.BetweenPitches }
const part = (tag: RunnerPlayKind) => ({ _tag: tag, fielders: [] })
const throwing = (position: FieldingPosition) => ({
  handlers: [{ position, madeError: true }], throwingError: true,
})
const fielders = (digits: string) => Array.from(digits, (digit) =>
  positionCodes[digit])
const handled = (digits: string) => ({
  handlers: fielders(digits).map((position) => ({ position, madeError: false })),
  throwingError: false,
})

it("keeps an out at third with a separate throwing error group", () => {
  const { replay, cursor, before } = withRunners([], 0)
  const input = { ...before, EVENT_CD: "20", PITCH_SEQ_TX: "X" }
  const text = "S7.BX3(56)(E9/TH)"
  const counts = expectEvent(input, text, {
    ...batterPlay(before.BAT_ID, bat.Single),
    fielders: fielders("7"),
    runners: { [origins.Batter]: { ...out(bases.Third),
      credits: [handled("56"), throwing(FieldingPosition.enums.RightField)] } },
  })
  expect(counts).toEqual({ "read:advanceOut": 1, "read:advanceError": 1,
    forceRemovedAtOutFalse: 1 })
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.outs).toBe(1)
})

it("keeps a safe attempt when the error is within the fielders' group", () => {
  const { replay, cursor, before } = withRunners([], 0)
  const input = { ...before, EVENT_CD: "20", BAT_DEST_ID: "2",
    PITCH_SEQ_TX: "X" }
  const text = "S7.BX2(7E4)"
  const counts = expectEvent(input, text, {
    ...batterPlay(before.BAT_ID, bat.Single),
    fielders: fielders("7"),
    runners: { [origins.Batter]: { ...reached(bases.Second), credits: [{
      handlers: [{ position: FieldingPosition.enums.LeftField, madeError: false },
        { position: FieldingPosition.enums.SecondBase, madeError: true }],
      throwingError: false,
    }] } },
  })
  expect(counts).toEqual({})
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.bases[bases.Second]).toMatchObject({
    value: { player: before.BAT_ID },
  })
})

it.each([
  { base: 1, target: bases.Second, text: "K+POCS2(2343)/DP" },
  { base: 3, target: bases.HomePlate, text: "K+POCSH(2512)/DP" },
])("reads $text as pickoff caught stealing", (item) => {
  const { replay, cursor, before } = withRunners([item.base], 0)
  const origin = item.base === 1 ? origins.First : origins.Third
  const input = { ...before, EVENT_CD: "3", DP_FL: "T",
    ["RUN" + String(item.base) + "_PK_FL"]: "T",
    ["RUN" + String(item.base) + "_CS_FL"]: "T",
    ["RUN" + String(item.base) + "_DEST_ID"]: "0",
    PITCH_SEQ_TX: "CCC", COUNT_TX: "02" }
  const counts = expectEvent(input, item.text, {
    ...batterPlay(before.BAT_ID, bat.Strikeout),
    marks: [PlayMark.enums.DoublePlay],
    alongside: [{ ...part(runner.PickoffCaughtStealing), base: item.target,
      fielders: fielders(item.base === 1 ? "2343" : "2512") }],
    runners: { [origins.Batter]: out(bases.First),
      [origin]: out(item.target) },
  })
  expect(counts).toEqual({ "read:POCS": 1, "read:POCSOut": 1,
    "readFallback:location": 1, batterOutAtFirst: 1,
    forceRemovedAtOutFalse: 2 })
  const played = applyPlay(replay, cursor, input, item.text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.outs).toBe(2)
})

it.each([
  { outs: 2, text: "5(2)/FO/G56", dest: "1", left: true },
  { outs: 2, text: "5(2)/FO/G56.1-2", dest: "2", left: false },
  { outs: 1, text: "5(2)/FO/G56.1-2", dest: "2", left: false },
])("translates the forced runner of $text with $outs outs", (item) => {
  const { replay, cursor, before } = withRunners([2, 1], item.outs)
  const input = { ...before, EVENT_CD: "19", BAT_DEST_ID: "1",
    RUN1_DEST_ID: item.dest, RUN2_DEST_ID: "0", BATTEDBALL_CD: "G",
    PITCH_SEQ_TX: "X" }
  const advanced = { [origins.First]: reached(bases.Second) }
  const counts = expectEvent(input, item.text, {
    ...batterPlay(before.BAT_ID, bat.FieldersChoice),
    battedBall: { type: BattedBallType.enums.Ground },
    runners: { [origins.Batter]: reached(bases.First),
      ...(item.left ? Rec.empty() : advanced),
      [origins.Second]: { ...out(bases.Third), credits: [handled("5")] } },
  })
  expect(counts).toEqual({ "read:mainOut": 1, forceRemovedAtOutFalse: 1,
    ...(item.left ? { forcedRunnerLeft: 1 } : Rec.empty()) })
  const played = applyPlay(replay, cursor, input, item.text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.outs).toBe(item.outs === 2 ? 0 : 2)
})

it.each([
  { token: "WP", kind: runner.WildPitch, code: "4", flag: "T" },
  { token: "PB", kind: runner.PassedBall, code: "4", flag: "F" },
  { token: "WP", kind: runner.WildPitch, code: "9", flag: "T" },
])("translates a steal with a $token advance by another runner", (item) => {
  const { replay, cursor, before } = withRunners([3, 1], 0)
  const input = { ...before, EVENT_CD: item.code, RUN1_SB_FL: "T",
    RUN1_DEST_ID: "2", RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1",
    [item.token + "_FL"]: item.flag }
  const text = "SB2.3-H(" + item.token + ")"
  const counts = expectEvent(input, text, {
    ...runnerPlay,
    parts: [{ ...part(runner.StolenBase), base: bases.Second },
      ...(item.flag === "T" ? Arr.empty() : [part(item.kind)])],
    runners: { [origins.First]: reached(bases.Second),
      [origins.Third]: { ...cross, ...(item.flag === "T" ?
        { cause: part(item.kind) } : Rec.empty()) } },
  })
  const reading = item.flag === "T" ? "read:advanceCause:" : "read:advance:"
  expect(counts).toEqual({ [Str.ReducerConcat.combineAll([reading, item.token])]: 1 })
  expectEquivalent(replay, input, text)
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.score[Team.enums.VisitingTeam]).toBe(1)
})

it("reads a WP cause on an already flagged steal runner", () => {
  const { replay, cursor, before } = withRunners([2, 1], 0)
  const input = { ...before, EVENT_CD: "4",
    RUN1_SB_FL: "T", RUN2_SB_FL: "T", RUN1_DEST_ID: "2", RUN2_DEST_ID: "3",
    WP_FL: "T" }
  const text = "SB3;SB2.1-2(WP)"
  const counts = expectEvent(input, text, { ...runnerPlay,
    parts: [{ ...part(runner.StolenBase), base: bases.Second },
      { ...part(runner.StolenBase), base: bases.Third }],
    runners: { [origins.First]: { ...reached(bases.Second),
      cause: part(runner.WildPitch) }, [origins.Second]: reached(bases.Third) },
  })
  expect(counts).toEqual({ "read:advanceCause:WP": 1 })
  const state = replay.state
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expectRunnerState(played.replay, state, { [bases.First]: Option.none(),
    [bases.Second]: state.bases[bases.First],
    [bases.Third]: state.bases[bases.Second],
  })
})

it("marks a ground-rule double with fan interference", () => {
  const { replay, cursor, before } = withRunners([1], 0)
  const input = { ...before, EVENT_CD: "21", BAT_DEST_ID: "2",
    RUN1_DEST_ID: "4", EVENT_RUNS_CT: "1", PITCH_SEQ_TX: "X" }
  const text = "DGR/7/FINT.1-H"
  const counts = expectEvent(input, text, {
    ...batterPlay(before.BAT_ID, bat.GroundRuleDouble),
    marks: [PlayMark.enums.Interference],
    runners: { [origins.Batter]: reached(bases.Second),
      [origins.First]: cross },
  })
  expect(counts).toEqual({ "read:DGR": 1, "read:interference": 1 })
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.score[Team.enums.VisitingTeam]).toBe(1)
})

it.each([
  { text: "S8/INT", marked: true }, { text: "S8/BR", marked: false },
])("reads only interference modifiers in $text", (item) => {
  const counts = expectEvent(row({ EVENT_CD: "20", BAT_DEST_ID: "1" }), item.text, {
    ...batterPlay("v1", bat.Single),
    fielders: fielders("8"),
    marks: item.marked ? [PlayMark.enums.Interference] : [],
    runners: { [origins.Batter]: reached(bases.First) },
  })
  expect(counts).toEqual(item.marked ? { "read:interference": 1 } : {})
})

it("charges a throwing error on an extra advance on a balk", () => {
  const { replay, cursor, before } = withRunners([1], 0)
  const input = { ...before, EVENT_CD: "11", RUN1_DEST_ID: "3" }
  const text = "BK.1-3(E1/TH)"
  const counts = expectEvent(input, text, {
    ...runnerPlay, parts: [part(runner.Balk)],
    runners: { [origins.First]: { ...reached(bases.Third),
      credits: [throwing(FieldingPosition.enums.Pitcher)] } },
  })
  expect(counts).toEqual({ "read:advanceError": 1 })
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.bases[bases.Third]).toMatchObject({
    value: { player: before.BASE1_RUN_ID },
  })
})
