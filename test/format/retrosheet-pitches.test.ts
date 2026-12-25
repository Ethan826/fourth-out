import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PitchMarker } from "../../src/domain/export.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { encodeEventFile, encodePitches } from
  "../../src/format/retrosheet/index.ts"
import { batterPlay, pitch } from "../support/encoded.ts"
import { playRecord, readItem } from "./retrosheet-fixtures.ts"

const outcomes = PitchOutcome.enums
const letters = [
  { letter: "A", outcome: outcomes.AutomaticStrike },
  { letter: "B", outcome: outcomes.Ball },
  { letter: "C", outcome: outcomes.CalledStrike },
  { letter: "F", outcome: outcomes.Foul },
  { letter: "H", outcome: outcomes.HitBatter },
  { letter: "I", outcome: outcomes.IntentionalBall },
  { letter: "K", outcome: outcomes.StrikeOfUnknownType },
  { letter: "L", outcome: outcomes.FoulBunt },
  { letter: "M", outcome: outcomes.MissedBunt },
  { letter: "N", outcome: outcomes.NoPitch },
  { letter: "O", outcome: outcomes.FoulTipOnBunt },
  { letter: "P", outcome: outcomes.Pitchout },
  { letter: "Q", outcome: outcomes.SwingingOnPitchout },
  { letter: "R", outcome: outcomes.FoulOnPitchout },
  { letter: "S", outcome: outcomes.SwingingStrike },
  { letter: "T", outcome: outcomes.FoulTip },
  { letter: "U", outcome: outcomes.Unknown },
  { letter: "V", outcome: outcomes.AutomaticBall },
  { letter: "X", outcome: outcomes.InPlay },
  { letter: "Y", outcome: outcomes.InPlayOnPitchout },
]

it("covers every pitch outcome", () => {
  expect(letters.map(({ outcome }) => outcome).sort())
    .toEqual(Object.values(outcomes).sort())
})

it.each(letters)("writes pitch $letter", ({ letter, outcome }) => {
  expect(encodePitches([readItem(pitch(outcome))]))
    .toEqual(Result.succeed(letter))
})

const pickoff = (base: Base, byCatcher = false) => ({
  _tag: GameEventKind.enums.PickoffThrow, base, byCatcher,
})

it("writes no bytes for an empty event file or pitch sequence", () => {
  expect(encodeEventFile([])).toEqual(Result.succeed(""))
  expect(encodePitches([])).toEqual(Result.succeed(""))
})

it.each([
  { item: pitch(outcomes.Ball, { catcherBlocked: true }), text: "*B" },
  { item: pitch(outcomes.Ball, { runnerGoing: true }), text: ">B" },
  { item: pitch(outcomes.Ball), text: "B" },
  { item: pickoff(Base.enums.First, true), text: "+1" },
  { item: pickoff(Base.enums.First), text: "1" },
])("writes the independent marker flags as $text", ({ item, text }) => {
  expect(encodePitches([readItem(item)])).toEqual(Result.succeed(text))
})

it("writes markers before their item only", () => {
  const items = [
    pitch(outcomes.Ball, { catcherBlocked: true, runnerGoing: true }),
    pickoff(Base.enums.First, true),
    pickoff(Base.enums.First), pickoff(Base.enums.Second),
    pickoff(Base.enums.Third), pitch(outcomes.NoPitch),
    pitch(outcomes.Ball), pitch(outcomes.CalledStrike),
  ]
  expect(encodePitches(items.map(readItem)))
    .toEqual(Result.succeed("*>B+1123NBC"))
})

const marker = { _tag: PitchMarker.enums.RunnerPlay }
it.each([
  { markers: [marker], expected: "BBC.F" },
  { markers: [marker, marker], expected: "BBC..F" },
])("writes $expected", ({ markers, expected }) => {
  const items = [
    pitch(outcomes.Ball), pitch(outcomes.Ball), pitch(outcomes.CalledStrike),
    ...markers, pitch(outcomes.Foul),
  ]
  expect(encodePitches(items.map(readItem))).toEqual(Result.succeed(expected))
})

const signaledWalk = batterPlay(
  BatterResult.enums.IntentionalWalkSignaled, "h1",
)

it.each([
  { awards: 3, expected: "BCVVV" },
  { awards: 2, expected: "BCVV" },
  { awards: 1, expected: "BCV" },
  { awards: 4, expected: "BCVVVV" },
])("writes $awards awards after the pitches", ({ awards, expected }) => {
  const record = playRecord({
    play: signaledWalk, awards,
    pitches: [pitch(outcomes.Ball), pitch(outcomes.CalledStrike)],
  })
  expect(encodeEventFile([record]))
    .toEqual(Result.succeed(`play,1,1,h1,00,${expected},IW\n`))
})

it("writes an automatic ball independently of signaled awards", () => {
  const record = playRecord({
    play: signaledWalk, awards: 2, pitches: [pitch(outcomes.AutomaticBall)],
  })
  expect(encodeEventFile([record]))
    .toEqual(Result.succeed("play,1,1,h1,00,VVV,IW\n"))
})

it("refuses a signaled walk without awards", () => {
  expect(encodeEventFile([playRecord({ play: signaledWalk })]))
    .toMatchObject({ failure: {
      _tag: "MissingWalkAwards", recordIndex: 0, field: "awards",
      reason: "A signaled walk needs an award count",
    } })
})

it.each([0, 5, -1])("refuses an award count of %s", (awards) => {
  expect(encodeEventFile([playRecord({ play: signaledWalk, awards })]))
    .toMatchObject({ failure: {
      _tag: "InvalidWalkAwards", recordIndex: 0, field: "awards",
      reason: "The award count must be from one through four",
    } })
})

it("refuses awards supplied without a signaled walk", () => {
  expect(encodeEventFile([playRecord({ awards: 1 })])).toMatchObject({
    failure: {
      _tag: "UnexpectedWalkAwards", recordIndex: 0, field: "awards",
      reason: "Only a signaled walk has an award count",
    },
  })
})
