import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult, BattedBallType, PlayMark, RunnerPlayKind } from
  "../../src/domain/plays.ts"
import { outcomesFor } from "../../tools/chadwick/outcomes.ts"
import { applyPlay } from "../../tools/chadwick/play.ts"
import { expectEvent, row } from "./fixtures.ts"
import { positionCodes } from "../../tools/chadwick/columns.ts"
import { withRunners } from "./text-fixtures.ts"

const bases = PlateBase.enums
const origins = RunnerOrigin.enums
const bat = BatterResult.enums
const mark = PlayMark.enums
const kind = DestinationKind.enums
const out = (at: PlateBase, order: number) =>
  ({ _tag: kind.Out, at, order, credits: [] })
const cross = (order: number) => ({ _tag: kind.Home, order, credits: [] })
const reached = (base: string) => ({ _tag: kind.Reached, base, credits: [] })
const fielders = (digits: string) => Array.from(digits, (digit) =>
  positionCodes[digit])
const handled = (digits: string) => ({
  handlers: fielders(digits).map((position) => ({ position, madeError: false })),
  throwingError: false,
})

it("reads a tag at third rather than a force at second", () => {
  const { replay, cursor, before } = withRunners([2, 1], 2)
  const input = { ...before, EVENT_CD: "20", BAT_DEST_ID: "1",
    RUN2_DEST_ID: "4", RUN1_DEST_ID: "0", EVENT_RUNS_CT: "1",
    BASE2_FORCE_FL: "T", PITCH_SEQ_TX: "X" }
  const text = "S7.2-H;1X3(75)"
  const counts = expectEvent(input, text, {
    _tag: GameEventKind.enums.BatterPlay, result: bat.Single,
    assertedBatter: before.BAT_ID, fielders: fielders("7"),
    marks: [], alongside: [],
    runners: { [origins.Batter]: reached(bases.First),
      [origins.First]: { ...out(bases.Third, 2), credits: [handled("75")] },
      [origins.Second]: cross(1) },
  })
  expect(counts).toEqual({ "read:advanceOut": 1, crossingOrder: 1,
    "read:outOrder": 1, forceRemovedAtOutFalse: 1 })
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.score[Team.enums.VisitingTeam]).toBe(1)
})

const doublePlays = [
  { text: "8/SF/DP.3-H;1X2(86)", balls: "F",
    batterFielders: "8", runnerFielders: "86",
    first: origins.Batter, runs: 1,
    marks: [mark.DoublePlay, mark.SacrificeFly],
    flags: { SF_FL: "T", DP_FL: "T" },
    counts: { "read:mainOut": 1, "read:advanceOut": 1 } },
  { text: "43(B)6(1)/GDP/G4S.3-H(NR)", balls: "G",
    batterFielders: "43", runnerFielders: "36",
    first: origins.Batter, runs: 1,
    marks: [mark.DoublePlay, mark.GroundedIntoDoublePlay],
    flags: { DP_FL: "T", GDP_FL: "T" },
    counts: { "read:mainOut": 2 } },
  { text: "64(1)3/GDP/G6.3-H", balls: "G",
    batterFielders: "43", runnerFielders: "64",
    first: origins.First, runs: 0,
    marks: [mark.DoublePlay, mark.GroundedIntoDoublePlay],
    flags: { DP_FL: "T", GDP_FL: "T" },
    counts: { "read:mainOut": 2 } },
]

it.each(doublePlays)("reads the written order of $text", (item) => {
  const { replay, cursor, before } = withRunners([3, 1], 1)
  const input = { ...before, ...item.flags, BATTEDBALL_CD: item.balls,
    RUN1_DEST_ID: "0", RUN3_DEST_ID: "4",
    EVENT_RUNS_CT: String(item.runs), PITCH_SEQ_TX: "X" }
  const batterFirst = item.first === origins.Batter
  const counts = expectEvent(input, item.text, {
    _tag: GameEventKind.enums.BatterPlay, result: bat.FieldedOut,
    assertedBatter: before.BAT_ID, fielders: fielders(item.batterFielders),
    alongside: [],
    battedBall: { type: item.balls === "F" ? BattedBallType.enums.Fly :
      BattedBallType.enums.Ground },
    marks: item.marks,
    runners: {
      [origins.Batter]: out(bases.First, 2),
      [origins.First]: { ...out(bases.Second, batterFirst ? 3 : 1),
        credits: [handled(item.runnerFielders)] },
      [origins.Third]: cross(item.runs === 1 ? 1 : 3),
    },
  })
  expect(counts).toEqual({ ...item.counts, forceRemovedAtOutFalse: 2,
    crossingOrder: 1, "read:outOrder": 1 })
  const played = applyPlay(replay, cursor, input, item.text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.score[Team.enums.VisitingTeam]).toBe(item.runs)
})

it("orders a strikeout before the alongside caught stealing", () => {
  const { replay, cursor, before } = withRunners([3, 1], 1)
  const input = { ...before, EVENT_CD: "3", DP_FL: "T",
    RUN1_DEST_ID: "0", RUN1_CS_FL: "T", RUN3_DEST_ID: "4",
    EVENT_RUNS_CT: "1", PITCH_SEQ_TX: "CCC", COUNT_TX: "02" }
  const text = "K+CS2(243)/DP.3-H(NR)"
  const counts = expectEvent(input, text, {
    _tag: GameEventKind.enums.BatterPlay, result: bat.Strikeout,
    assertedBatter: before.BAT_ID, fielders: [], marks: [mark.DoublePlay],
    alongside: [{ _tag: RunnerPlayKind.enums.CaughtStealing,
      base: bases.Second, fielders: fielders("243") }],
    runners: { [origins.Batter]: out(bases.First, 2),
      [origins.First]: out(bases.Second, 3), [origins.Third]: cross(1) },
  })
  expect(counts).toEqual({ batterOutAtFirst: 1, stealOutBase: 1,
    "readFallback:location": 2, forceRemovedAtOutFalse: 2,
    crossingOrder: 1, "read:outOrder": 1, "read:batterOutOrder": 1,
    "read:alongsideOutOrder": 1 })
  const played = applyPlay(replay, cursor, input, text)
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.state.score[Team.enums.VisitingTeam]).toBe(1)
})

it("falls back on a read out whose destination says safe", () => {
  const { value, tally: counts } = outcomesFor(row({ EVENT_CD: "20", BAT_DEST_ID: "2" }),
    "S7.BX3(56)", true)
  expect(value).toEqual(Result.succeed({
    [origins.Batter]: reached(bases.Second),
  }))
  expect(counts).toEqual({ "readFallback:location": 1 })
})

it("falls back on duplicate out locations for the same origin", () => {
  const { value, tally: counts } = outcomesFor(row({ EVENT_CD: "20", BAT_DEST_ID: "1",
    BASE1_RUN_ID: "v9" }), "S7.1X3(75);1XH(72)", true)
  expect(value)
    .toEqual(Result.succeed({ [origins.Batter]: reached(bases.First),
      [origins.First]: { _tag: kind.Out, at: bases.Second, credits: [] } }))
  expect(counts).toEqual({ "readFallback:location": 1,
    runnerOutAtNextBase: 1, forceRemovedAtOutFalse: 1 })
})

it("falls back on the entire order if an out is missing from the text", () => {
  const input = row({ OUTS_CT: "1", BASE1_RUN_ID: "v8",
    BASE3_RUN_ID: "v9", RUN3_DEST_ID: "4", EVENT_RUNS_CT: "0" })
  const { value, tally: counts } = outcomesFor(input, "43(B).3-H", true)
  expect(value)
    .toEqual(Result.succeed({ [origins.Batter]: out(bases.First, 2),
      [origins.First]: out(bases.Second, 1), [origins.Third]: cross(3) }))
  expect(counts).toEqual({ "read:mainOut": 1, "readFallback:location": 1,
    runnerOutAtNextBase: 1, forceRemovedAtOutFalse: 2, crossingOrder: 1,
    order: 1, "readFallback:order": 1 })
})
