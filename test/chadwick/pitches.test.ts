import { assert, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, RunnerPlayKind, RunnerPlayTiming } from
  "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { newPitches, pitchItems } from "../../tools/chadwick/pitches.ts"
import { applyPitches, applyPlay, checkStep, type PitchCursor } from
  "../../tools/chadwick/play.ts"
import { applyEvent, beginReplay } from "../../tools/chadwick/replay.ts"
import { readGames } from "../../tools/chadwick/input.ts"
import { setupOf, substitution } from "../../tools/chadwick/records.ts"
import { expectEvent, setupText, row } from "./fixtures.ts"
import { withRunners } from "./text-fixtures.ts"

const outcomes = PitchOutcome.enums
const cases = [
  ["A", outcomes.AutomaticStrike], ["B", outcomes.Ball],
  ["C", outcomes.CalledStrike], ["F", outcomes.Foul],
  ["H", outcomes.HitBatter], ["I", outcomes.IntentionalBall],
  ["K", outcomes.StrikeOfUnknownType], ["L", outcomes.FoulBunt],
  ["M", outcomes.MissedBunt], ["N", outcomes.NoPitch],
  ["O", outcomes.FoulTipOnBunt], ["P", outcomes.Pitchout],
  ["Q", outcomes.SwingingOnPitchout], ["R", outcomes.FoulOnPitchout],
  ["S", outcomes.SwingingStrike], ["T", outcomes.FoulTip],
  ["U", outcomes.Unknown], ["V", outcomes.AutomaticBall],
  ["X", outcomes.InPlay], ["Y", outcomes.InPlayOnPitchout],
]
const pitch = (outcome: string, catcherBlocked = false, runnerGoing = false) =>
  ({ _tag: GameEventKind.enums.Pitch, outcome, catcherBlocked, runnerGoing,
    divergence: Option.none() })

it.each(cases)("decodes pitch %s", (letter, outcome) => {
  expect(pitchItems(letter).value).toEqual(Result.succeed([pitch(outcome)]))
})

it("attaches combined markers to the next pitch or throw only", () => {
  expect(pitchItems("B*>C+123.!?#-F").value).toEqual(Result.succeed([
    pitch(outcomes.Ball), pitch(outcomes.CalledStrike, true, true),
    { _tag: GameEventKind.enums.PickoffThrow, base: Base.enums.First,
      byCatcher: true },
    { _tag: GameEventKind.enums.PickoffThrow, base: Base.enums.Second,
      byCatcher: false },
    { _tag: GameEventKind.enums.PickoffThrow, base: Base.enums.Third,
      byCatcher: false },
    pitch(outcomes.Foul),
  ]))
  expect(pitchItems("X+").value).toEqual(Result.succeed([pitch(outcomes.InPlay)]))
})

it("reads only the added suffix of a growing pitch string", () => {
  expect(newPitches("BC", "BCF").value)
    .toEqual(Result.succeed([pitch(outcomes.Foul)]))
  expect(newPitches("BC", "BC").value).toEqual(Result.succeed([]))
  expect(newPitches("BC", "").value).toEqual(Result.succeed([]))
  expect(newPitches("BC", "BX").value).toMatchObject({
    failure: { detail: "pitchPrefix" },
  })
  expect(newPitches("", "B").value).toEqual(Result.succeed([pitch(outcomes.Ball)]))
})

const replayForTest = () => {
  const game = readGames(setupText())[0]
  assert(game !== undefined)
  const setup = setupOf(game)
  assert(Result.isSuccess(setup))
  const replay = beginReplay(game.id, setup.success)
  assert(Result.isSuccess(replay))
  return replay.success
}

it("reads an NP pitch before a substitution without repeating it", () => {
  const replay = replayForTest()
  const cursor = { sequence: "" }
  const first = applyPitches(replay, cursor, "B")
  expect(first.problem).toEqual(Option.none())
  const changed = substitution(["sub", "h10", "New", "1", "1", "1"])
  assert(Result.isSuccess(changed))
  const applied = applyEvent(first.replay, changed.success)
  assert(Result.isSuccess(applied))
  const last = applyPitches(applied.success, first.cursor, "BX", row({
    COUNT_TX: "10", PITCH_SEQ_TX: "BX",
  }))
  expect(last.problem).toEqual(Option.none())
  expect(last.replay.state.plateAppearance.count).toMatchObject({
    value: { balls: 1, strikes: 0 },
  })
  expect(last.replay.events).toHaveLength(3)
})

it.each([
  { code: "2", sequence: "BCX", correct: "11" },
  { code: "15", sequence: "BC", correct: "11", signal: "BCVVV" },
])("checks count at the checkpoint for $code", (item) => {
  const stated = row({ EVENT_CD: item.code, COUNT_TX: item.correct,
    PITCH_SEQ_TX: item.signal ?? item.sequence })
  expect(applyPitches(replayForTest(), { sequence: "" }, item.sequence, stated)
    .problem).toEqual(Option.none())
  expect(applyPitches(replayForTest(), { sequence: "" }, item.sequence,
    { ...stated, COUNT_TX: "00" }).problem)
    .toMatchObject({ value: { kind: "differs:count" } })
})

it.each([
  ["BC", "10", "before"], ["BC", "11", "after"],
  ["BN", "10", "both"], ["BC", "00", "neither"],
  ["BC", "??", "neither"], ["", "00", "neither"],
])("tallies runner count %s %s as %s", (sequence, stated, timing) => {
  const replay = replayForTest()
  const cursor: PitchCursor = { sequence: "" }
  const played = applyPitches(replay, cursor, sequence, row({
    EVENT_CD: "4", COUNT_TX: stated,
  }))
  expect(played.problem).toEqual(Option.none())
  expect(played.tally["read:runnerCount:" + timing]).toBe(1)
})

it("uses the preceding NP pitch checkpoints on a runner row", () => {
  const replay = replayForTest()
  const cursor: PitchCursor = { sequence: "" }
  const first = applyPitches(replay, cursor, "BC")
  expect(first.problem).toEqual(Option.none())
  const last = applyPitches(first.replay, first.cursor, "BC1", row({
    EVENT_CD: "8", COUNT_TX: "10",
  }))
  expect(last.problem).toEqual(Option.none())
  expect(last.tally["read:runnerCount:before"]).toBe(1)
})

it("resets pitches after a third out on the bases mid-count", () => {
  let played = checkStep(replayForTest(), { sequence: "" })
  const play = (changes: Parameters<typeof row>[0], text: string) => {
    played = applyPlay(played.replay, played.cursor, row(changes), text)
    expect(played.problem).toEqual(Option.none())
  }
  play({ EVENT_CD: "20", BAT_DEST_ID: "1", PITCH_SEQ_TX: "X",
    COUNT_TX: "00" }, "S")
  play({ BAT_ID: "v2", BASE1_RUN_ID: "v1", RUN1_DEST_ID: "1",
    PITCH_SEQ_TX: "X", COUNT_TX: "00" }, "8")
  play({ BAT_ID: "v3", BASE1_RUN_ID: "v1", RUN1_DEST_ID: "1",
    OUTS_CT: "1", PITCH_SEQ_TX: "X", COUNT_TX: "00" }, "8")
  play({ BAT_ID: "v4", BASE1_RUN_ID: "v1", RUN1_CS_FL: "T",
    OUTS_CT: "2", EVENT_CD: "6", PITCH_SEQ_TX: "B", COUNT_TX: "22" },
  "CS2")
  expect(played.cursor.sequence).toBe("")
  expect(played.replay.state.plateAppearance.count).toMatchObject({
    value: { balls: 0, strikes: 0 },
  })
  play({ BAT_HOME_ID: "1", BAT_ID: "h1", PIT_ID: "v1",
    POS2_FLD_ID: "v2", PITCH_SEQ_TX: "CX", COUNT_TX: "01" }, "8")
  expect(played.cursor.sequence).toBe("")
})

it("compares the count before retaining the interference pitch", () => {
  const replay = replayForTest()
  const cursor = { sequence: "" }
  const input = row({ EVENT_CD: "17", BAT_DEST_ID: "1",
    PITCH_SEQ_TX: "CCBX", COUNT_TX: "12", ERR1_FLD_CD: "2" })
  const readings = expectEvent(input, "C/E2", {
    _tag: GameEventKind.enums.BatterPlay,
    result: BatterResult.enums.CatchersInterference,
    assertedBatter: "v1", fielders: [FieldingPosition.enums.Catcher],
    alongside: [], marks: [],
    runners: { [RunnerOrigin.enums.Batter]: {
      _tag: DestinationKind.enums.Reached, base: Base.enums.First,
      credits: [],
    } },
  })
  expect(readings).toEqual({})
  const played = applyPlay(replay, cursor, input, "C/E2", readings)
  expect(played.problem).toEqual(Option.none())
  expect(played.tally).toEqual({
    "read:pitchExtension": 1, "read:pitchItem:C": 2,
    "read:pitchItem:B": 1, "read:pitchItem:X": 1, creditsAgree: 1 })
  expect(played.replay.events.slice(0, 4)).toEqual([
    pitch(outcomes.CalledStrike), pitch(outcomes.CalledStrike),
    pitch(outcomes.Ball), pitch(outcomes.InPlay),
  ])
  expect(played.replay.events).toHaveLength(5)
  expect(played.replay.state.bases[Base.enums.First]).toMatchObject({
    value: { player: "v1" },
  })
})

it("ignores moving dots in a cumulative pitch string", () => {
  const extension = newPitches("CBLBFF", ".CBLBFFBFB")
  expect(extension.value).toEqual(Result.succeed([
    pitch(outcomes.Ball), pitch(outcomes.Foul), pitch(outcomes.Ball),
  ]))
  expect(extension.tally).toEqual({})
  expect(newPitches("C.BLBFF", "CBLBFF").value).toEqual(Result.succeed([]))
  const replay = replayForTest()
  const cursor = { sequence: "" }
  const first = applyPitches(replay, cursor, "CBLBFF")
  expect(first.problem).toEqual(Option.none())
  const last = applyPitches(first.replay, first.cursor, ".CBLBFFBFB")
  expect(last.problem).toEqual(Option.none())
  expect(last.replay.events.slice(-3)).toEqual([
    pitch(outcomes.Ball), pitch(outcomes.Foul), pitch(outcomes.Ball),
  ])
  expect(last.tally).toEqual({ "read:pitchExtension": 1,
    "read:pitchItem:B": 2, "read:pitchItem:F": 1 })
})

it("drops and counts a runner-going marker before a pickoff throw", () => {
  const { replay, cursor, before } = withRunners([1], 0)
  const input = { ...before, EVENT_CD: "8", RUN1_PK_FL: "T",
    RUN1_CS_FL: "T", RUN1_DEST_ID: "0", PITCH_SEQ_TX: "C>1",
    COUNT_TX: "01" }
  const readings = expectEvent(input, "POCS2(134)", {
    _tag: GameEventKind.enums.RunnerPlay,
    timing: RunnerPlayTiming.enums.BetweenPitches,
    parts: [{ _tag: RunnerPlayKind.enums.PickoffCaughtStealing,
      base: Base.enums.Second, fielders: [FieldingPosition.enums.Pitcher,
        FieldingPosition.enums.FirstBase, FieldingPosition.enums.SecondBase] }],
    runners: { [RunnerOrigin.enums.First]: {
      _tag: DestinationKind.enums.Out, at: Base.enums.Second, credits: [],
    } },
  })
  expect(readings).toEqual({ "read:POCS": 1, "read:POCSOut": 1,
    forceRemovedAtOutFalse: 1 })
  const played = applyPlay(replay, cursor, input, "POCS2(134)", readings)
  expect(played.problem).toEqual(Option.none())
  expect(played.tally.runnerGoingBeforeThrow).toBe(1)
  const last = applyPitches(played.replay, played.cursor, "C>1B", undefined,
    played.tally)
  expect(last.problem).toEqual(Option.none())
  expect(last.replay.events.slice(-3)).toMatchObject([
    { _tag: GameEventKind.enums.PickoffThrow, base: Base.enums.First,
      byCatcher: false },
    { _tag: GameEventKind.enums.RunnerPlay },
    pitch(outcomes.Ball),
  ])
  expect(last.tally.runnerGoingBeforeThrow).toBe(1)
  const { value: catcherPitches, tally: catcherCounts } = pitchItems("C>+1B")
  expect(catcherPitches).toEqual(Result.succeed([
    pitch(outcomes.CalledStrike),
    { _tag: GameEventKind.enums.PickoffThrow, base: Base.enums.First,
      byCatcher: true },
    pitch(outcomes.Ball),
  ]))
  expect(catcherCounts).toEqual({ runnerGoingBeforeThrow: 1 })
})
