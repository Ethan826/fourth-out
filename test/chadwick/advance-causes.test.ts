import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Record as Rec, Result } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult, RunnerPlayKind } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventField } from "../../src/format/retrosheet/event.ts"
import { applyPlay, applyPitches } from "../../tools/chadwick/play.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import type { Counts } from "../../tools/chadwick/problem.ts"
import { expectEvent } from "./fixtures.ts"
import { withRunners } from "./text-fixtures.ts"
import { expectEquivalent, expectRunnerState, home, part, reached,
  runnerPlay } from "./cause-fixtures.ts"

const bases = PlateBase.enums
const origins = RunnerOrigin.enums
const runner = RunnerPlayKind.enums
const stealSecond = { ...part(runner.StolenBase), base: bases.Second }
const stealThird = { ...part(runner.StolenBase), base: bases.Third }
const wildPitchReading = "read:advanceCause:WP"
const passedBallReading = "read:advanceCause:PB"
const stealRow = { EVENT_CD: "4", RUN1_SB_FL: "T", RUN1_DEST_ID: "2",
  RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1", WP_FL: "T" }

it("reads NR without changing the outcome and writes the advance cause", () => {
  const { replay, before } = withRunners([3, 1], 0)
  const input = { ...before, ...stealRow }
  const text = "SB2.3-H(WP)(NR)"
  const counts: Counts = Rec.empty()
  expectEvent(input, text, { ...runnerPlay, parts: [stealSecond],
    runners: { [origins.First]: reached(bases.Second),
      [origins.Third]: home(runner.WildPitch) },
  }, counts)
  expect(counts).toEqual({ [wildPitchReading]: 1 })
  expectEquivalent(replay, input, text)
  const translated = translate(input, text, false, Rec.empty())
  assert(Result.isSuccess(translated))
  assert(Predicate.isTagged(translated.success, GameEventKind.enums.RunnerPlay))
  expect(encodeEventField(translated.success))
    .toEqual(Result.succeed("SB2.3-H(WP);1-2"))
})

it("counts two marked advances, including the flagged runner", () => {
  const { replay, cursor, before } = withRunners([3, 1], 0)
  const input = { ...before, ...stealRow, RUN1_DEST_ID: "3" }
  const counts: Counts = Rec.empty()
  const text = "SB2.3-H(WP)(NR);1-3(WP)"
  expectEvent(input, text, {
    ...runnerPlay, parts: [stealSecond], runners: {
      [origins.First]: reached(bases.Third, runner.WildPitch),
      [origins.Third]: home(runner.WildPitch),
    },
  }, counts)
  expect(counts).toEqual({ [wildPitchReading]: 2 })
  const state = replay.state
  expect(applyPlay(replay, cursor, input, text, Rec.empty())).toBeUndefined()
  expectRunnerState(replay, { ...state, score: { ...state.score,
    [Team.enums.VisitingTeam]: 1 } }, { [bases.First]: Option.none(),
    [bases.Second]: Option.none(), [bases.Third]: state.bases[bases.First],
  })
  expect(replay.state.score[Team.enums.VisitingTeam]).toBe(1)
})

it("reads a passed ball on the runner from first", () => {
  const { replay, before } = withRunners([2, 1], 0)
  const input = { ...before, EVENT_CD: "4", RUN2_SB_FL: "T",
    RUN1_DEST_ID: "2", RUN2_DEST_ID: "3", PB_FL: "T" }
  const counts: Counts = Rec.empty()
  expectEvent(input, "SB3.1-2(PB)", { ...runnerPlay, parts: [stealThird],
    runners: { [origins.First]: reached(bases.Second, runner.PassedBall),
      [origins.Second]: reached(bases.Third) },
  }, counts)
  expect(counts).toEqual({ [passedBallReading]: 1 })
  expectEquivalent(replay, input, "SB3.1-2(PB)")
})

it.each([
  { text: "K+SB2.B-1(WP)", code: "3", result: BatterResult.enums.Strikeout,
    pitches: "CCS", count: "02", outs: 2, runners: [1],
    changes: { BAT_DEST_ID: "1", RUN1_DEST_ID: "2" },
    outcomes: { [origins.First]: reached(bases.Second),
      [origins.Batter]: reached(bases.First, runner.WildPitch) } },
  { text: "W+SB2.3-H(WP)", code: "14", result: BatterResult.enums.Walk,
    pitches: "BBBB", count: "30", outs: 0, runners: [3, 1],
    changes: { BAT_DEST_ID: "1", RUN1_DEST_ID: "2", RUN3_DEST_ID: "4",
      EVENT_RUNS_CT: "1" },
    outcomes: { [origins.First]: reached(bases.Second),
      [origins.Third]: home(runner.WildPitch),
      [origins.Batter]: reached(bases.First) } },
])("reads $text after the legal terminal pitch", (item) => {
  const { replay, cursor, before } = withRunners(item.runners, item.outs)
  const input = { ...before, ...item.changes, EVENT_CD: item.code,
    RUN1_SB_FL: "T", WP_FL: "T", PITCH_SEQ_TX: item.pitches,
    COUNT_TX: item.count }
  const counts: Counts = Rec.empty()
  expectEvent(input, item.text, { _tag: GameEventKind.enums.BatterPlay,
    result: item.result, assertedBatter: before.BAT_ID, fielders: Arr.empty(),
    marks: Arr.empty(), alongside: [stealSecond], runners: item.outcomes,
  }, counts, true)
  expect(counts).toEqual({ [wildPitchReading]: 1 })
  expect(applyPitches(replay, cursor, item.pitches, input, Rec.empty()))
    .toBeUndefined()
  expectEquivalent(replay, input, item.text)
})

it.each([
  { text: "DI.1-3(WP)", code: "5", kind: runner.DefensiveIndifference,
    target: bases.Third, dest: "3" },
  { text: "OA.1-2(WP)", code: "12", kind: runner.OtherAdvance,
    target: bases.Second, dest: "2" },
])("reads $text and places the runner", (item) => {
  const { replay, cursor, before } = withRunners([1], 0)
  const input = { ...before, EVENT_CD: item.code, RUN1_DEST_ID: item.dest,
    WP_FL: "T" }
  const counts: Counts = Rec.empty()
  expectEvent(input, item.text, { ...runnerPlay, parts: [part(item.kind)],
    runners: { [origins.First]: reached(item.target, runner.WildPitch) },
  }, counts)
  expect(counts).toEqual({ [wildPitchReading]: 1 })
  const state = replay.state
  expect(applyPlay(replay, cursor, input, item.text, Rec.empty()))
    .toBeUndefined()
  expectRunnerState(replay, state, { [bases.First]: Option.none(),
    [bases.Second]: item.target === bases.Second ?
      state.bases[bases.First] : Option.none(),
    [bases.Third]: item.target === bases.Third ?
      state.bases[bases.First] : Option.none(),
  })
})

it("reads a balk with a cause on one of its two advances", () => {
  const { replay, cursor, before } = withRunners([2, 1], 0)
  const input = { ...before, EVENT_CD: "11", WP_FL: "T", RUN1_DEST_ID: "2",
    RUN2_DEST_ID: "3" }
  const counts: Counts = Rec.empty()
  const text = "BK.1-2;2-3(WP)"
  expectEvent(input, text, { ...runnerPlay, parts: [part(runner.Balk)],
    runners: {
    [origins.First]: reached(bases.Second),
    [origins.Second]: reached(bases.Third, runner.WildPitch),
  } }, counts)
  expect(counts).toEqual({ [wildPitchReading]: 1 })
  const state = replay.state
  expect(applyPlay(replay, cursor, input, text, Rec.empty())).toBeUndefined()
  expectRunnerState(replay, state, { [bases.First]: Option.none(),
    [bases.Second]: state.bases[bases.First],
    [bases.Third]: state.bases[bases.Second],
  })
})

it.each([
  { text: "CS2(26).3-H(PB)", code: "6", flag: "RUN1_CS_FL", causeFlag: "PB_FL",
    partKind: runner.CaughtStealing, at: bases.Second,
    runners: [3, 1], changes: { RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1" },
    fielders: [FieldingPosition.enums.Catcher,
      FieldingPosition.enums.Shortstop],
    outcomes: { [origins.Third]: home(runner.PassedBall) },
    reading: "stealOutBase", count: passedBallReading },
  { text: "PO1(13).2-3(WP)", code: "8", flag: "RUN1_PK_FL", causeFlag: "WP_FL",
    partKind: runner.Pickoff, at: bases.First,
    runners: [2, 1], changes: { RUN2_DEST_ID: "3" },
    fielders: [FieldingPosition.enums.Pitcher,
      FieldingPosition.enums.FirstBase],
    outcomes: { [origins.Second]: reached(bases.Third, runner.WildPitch) },
    reading: "pickoffOutBase", count: wildPitchReading },
])("keeps the fielders of $text", (item) => {
  const { replay, before } = withRunners(item.runners, 0)
  const input = { ...before, ...item.changes, EVENT_CD: item.code,
    RUN1_DEST_ID: "0", [item.flag]: "T", [item.causeFlag]: "T" }
  const counts: Counts = Rec.empty()
  expectEvent(input, item.text, { ...runnerPlay,
    parts: [{ _tag: item.partKind, base: item.at, fielders: item.fielders }],
    runners: { ...item.outcomes, [origins.First]: {
      _tag: DestinationKind.enums.Out, at: item.at, credits: Arr.empty() } },
  }, counts)
  expect(counts).toEqual({ [item.count]: 1, [item.reading]: 1,
    "readFallback:location": 1, forceRemovedAtOutFalse: 1 })
  expectEquivalent(replay, input, item.text)
})

it("keeps an error credit on the outcome with the cause", () => {
  const { replay, before } = withRunners([3, 1], 0)
  const input = { ...before, ...stealRow, ERR1_FLD_CD: "2" }
  const counts: Counts = Rec.empty()
  const text = "SB2.3-H(WP)(E2)"
  expectEvent(input, text, { ...runnerPlay, parts: [stealSecond], runners: {
    [origins.First]: reached(bases.Second), [origins.Third]: {
      ...home(runner.WildPitch), credits: [{
      handlers: [{ position: FieldingPosition.enums.Catcher, madeError: true }],
      throwingError: false,
    }] },
  } }, counts)
  expect(counts).toEqual({ [wildPitchReading]: 1, "read:advanceError": 1 })
  expectEquivalent(replay, input, text)
})
