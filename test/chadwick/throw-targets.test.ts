import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Record as Rec, Result, String as Str } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { encodeGameEvent, GameEventKind } from "../../src/domain/events.ts"
import { BatterResult, BattedBallType, PlayMark, RunnerPlayKind,
  RunnerPlayTiming } from "../../src/domain/plays.ts"
import { positionCodes } from "../../tools/chadwick/columns.ts"
import { isCreditCount } from "../../tools/chadwick/credit-check.ts"
import { creditDifferences } from "../../tools/chadwick/credit-oracle.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { applyPlay } from "../../tools/chadwick/play.ts"
import type { Counts } from "../../tools/chadwick/problem.ts"
import { translate, translateLegacy } from "../../tools/chadwick/translate.ts"
import { row } from "./fixtures.ts"
import { withRunners } from "./text-fixtures.ts"

const bases = PlateBase.enums
const origins = RunnerOrigin.enums
const dest = DestinationKind.enums
const bat = BatterResult.enums
const ball = BattedBallType.enums
const runner = RunnerPlayKind.enums
const positions = (digits: string) => Array.from(digits, (digit) =>
  positionCodes[digit])
const errorGroup = (digit: string, throwingError: boolean) => ({
  handlers: [{ position: positionCodes[digit], madeError: true }],
  throwingError,
})
const outGroup = (digits: string) => ({
  handlers: positions(digits).map((position) => ({ position, madeError: false })),
  throwingError: false,
})
const reached = (base: PlateBase) => ({ _tag: dest.Reached, base,
  credits: Arr.empty() })
const crossed = { _tag: dest.Home, credits: Arr.empty() }
const batterPlay = (result: BatterResult, digits: string) => ({
  _tag: GameEventKind.enums.BatterPlay, result, assertedBatter: "v1",
  fielders: positions(digits), marks: Arr.empty(), alongside: Arr.empty(),
})
const runnerPlay = { _tag: GameEventKind.enums.RunnerPlay,
  timing: RunnerPlayTiming.enums.BetweenPitches }

const credited = (input: Row, text: string, expected: object) => {
  const counts = Rec.empty<string, number>()
  const translated = translate(input, text, false, counts)
  assert(Result.isSuccess(translated))
  expect(Result.flatMap(translated, encodeGameEvent))
    .toEqual(Result.succeed(expected))
  expect(creditDifferences(translated.success, input)).toEqual(Arr.empty())
  expect(Object.fromEntries(Object.entries(counts).filter(([name]) =>
    isCreditCount(name)))).toEqual({ creditsAgree: 1 })
  return counts
}

const errorInput = row({ EVENT_CD: "18", BAT_DEST_ID: "1",
  ERR1_FLD_CD: "1", SH_FL: "T", FLD_CD: "1" })
const errorPlay = { ...batterPlay(bat.ReachedOnError, "1"),
  marks: [PlayMark.enums.SacrificeHit],
  runners: { [origins.Batter]: reached(bases.First) } }

const strikeoutInput = row({ EVENT_CD: "3", BAT_DEST_ID: "1",
  ERR1_FLD_CD: "2" })
const strikeoutPlay = { ...batterPlay(bat.Strikeout, Str.empty),
  runners: { [origins.Batter]: { ...reached(bases.First),
    credits: [errorGroup("2", true)] } } }

const stealInput = row({ EVENT_CD: "4", BASE1_RUN_ID: "v9",
  RUN1_DEST_ID: "3", RUN1_SB_FL: "T", ERR1_FLD_CD: "2" })
const stealPlay = { ...runnerPlay, parts: [{ _tag: runner.StolenBase,
  base: bases.Second, fielders: Arr.empty() }],
  runners: { [origins.First]: { ...reached(bases.Third),
    credits: [errorGroup("2", true)] } } }

// The credit columns and destinations are from 2010 CIN, CSV line 1739.
const singleInput = row({ EVENT_CD: "20", BAT_DEST_ID: "2",
  BASE1_RUN_ID: "v8", BASE2_RUN_ID: "v9", RUN2_DEST_ID: "3",
  FLD_CD: "9", BATTEDBALL_CD: "G", PO1_FLD_CD: "6",
  ASS1_FLD_CD: "9", ASS2_FLD_CD: "3" })
const singlePlay = { ...batterPlay(bat.Single, "9"),
  battedBall: { type: ball.Ground }, runners: {
    [origins.Batter]: reached(bases.Second),
    [origins.First]: { _tag: dest.Out, at: bases.Third,
      credits: [outGroup("936")] },
    [origins.Second]: reached(bases.Third),
  } }

const forms = [
  { plain: "E1/TH/SH", input: errorInput, expected: errorPlay },
  { plain: "K+E2/TH.B-1", input: strikeoutInput, expected: strikeoutPlay },
  { plain: "SB2.1-3(E2/TH)", input: stealInput, expected: stealPlay },
  { plain: "S9/G4+.2-3;1X3(936);B-2(TH)", input: singleInput,
    expected: singlePlay },
]

it.each(forms.flatMap((form) => ["1", "2", "3", "H"].map((target) => ({
  ...form, text: form.plain.replace("TH", `TH${target}`),
}))))("reads $text exactly like $plain", (item) => {
  credited(item.input, item.text, item.expected)
  credited(item.input, item.plain, item.expected)
})

it("keeps the fielder on a sacrifice fielder's choice", () => {
  const input = row({ EVENT_CD: "19", BAT_DEST_ID: "1",
    BASE1_RUN_ID: "v9", RUN1_DEST_ID: "2", SH_FL: "T", FLD_CD: "1",
    BATTEDBALL_CD: "G" })
  const expected = { ...batterPlay(bat.FieldersChoice, "1"),
    marks: [PlayMark.enums.SacrificeHit], battedBall: { type: ball.Ground },
    runners: { [origins.Batter]: reached(bases.First),
      [origins.First]: reached(bases.Second) } }
  credited(input, "FC1/TH2/SH.1-2", expected)
  credited(input, "FC1/TH/SH.1-2", expected)
})

it("reads the home target on a double (2011 MIL, CSV line 4079)", () => {
  const input = row({ EVENT_CD: "21", BAT_DEST_ID: "3",
    BASE1_RUN_ID: "v9", RUN1_DEST_ID: "4", EVENT_RUNS_CT: "1",
    FLD_CD: "7", BATTEDBALL_CD: "L", ERR1_FLD_CD: "6" })
  credited(input, "D7/L78M+.1-H;B-3(E6/THH)", {
    ...batterPlay(bat.Double, "7"), battedBall: { type: ball.Line },
    runners: { [origins.First]: crossed,
      [origins.Batter]: { ...reached(bases.Third),
        credits: [errorGroup("6", true)] } },
  })
})

it.each([
  { text: "E6/TH2.2-H(E9/THH)", plain: "E6/TH.2-H(E9/TH)",
    destination: "4", outcome: crossed, throwing: true },
  { text: "E6.2-3(E9/THH)", plain: "E6.2-3(E9/TH)",
    destination: "3", outcome: reached(bases.Third), throwing: true },
  { text: "E6/TH2.2-3(E9)", plain: "E6/TH.2-3(E9)",
    destination: "3", outcome: reached(bases.Third), throwing: false },
])("reads every credit on $text", (item) => {
  const input = row({ EVENT_CD: "18", BAT_DEST_ID: "1", BASE2_RUN_ID: "v9",
    RUN2_DEST_ID: item.destination, FLD_CD: "3", ERR1_FLD_CD: "6",
    ERR2_FLD_CD: "9" })
  const expected = { ...batterPlay(bat.ReachedOnError, "6"), runners: {
    [origins.Batter]: reached(bases.First),
    [origins.Second]: { ...item.outcome,
      credits: [errorGroup("9", item.throwing)] },
  } }
  credited(input, item.text, expected)
  credited(input, item.plain, expected)
})

it("keeps the balk's extra advance (2011 DET, CSV line 1541)", () => {
  const { replay, cursor, before } = withRunners([1], 0)
  const input = { ...before, EVENT_CD: "11", RUN1_DEST_ID: "3",
    ERR1_FLD_CD: "1" }
  const text = "BK.1-3(E1/TH2)"
  const expected = { ...runnerPlay, parts: [{ _tag: runner.Balk,
    fielders: Arr.empty() }], runners: { [origins.First]: {
    ...reached(bases.Third), credits: [errorGroup("1", true)],
  } } }
  expect(credited(input, text, expected)).toEqual({
    "read:advanceError": 1, creditsAgree: 1,
  })
  expect(credited(input, "BK.1-3(E1/TH)", expected)).toEqual({
    "read:advanceError": 1, creditsAgree: 1,
  })
  const counts = Rec.empty<string, number>()
  expect(applyPlay(replay, cursor, input, text, counts)).toBeUndefined()
  expect(counts).toMatchObject({ "read:advanceError": 1, creditsAgree: 1 })
  expect(replay.state.bases[bases.Third]).toMatchObject({
    value: { player: before.BASE1_RUN_ID },
  })
})

const expectUnread = (input: Row, text: string, reason: string) => {
  const legacyCounts: Counts = Rec.empty()
  const counts: Counts = Rec.empty()
  const legacy = translateLegacy(input, text, false, legacyCounts)
  assert(Result.isSuccess(legacy))
  expect(translate(input, text, false, counts)).toEqual(legacy)
  expect(counts).toEqual({ ...legacyCounts, creditsNotRead: 1,
    [Str.ReducerConcat.combineAll(["creditsNotRead:", reason])]: 1 })
  return legacy
}

it.each(forms.flatMap((form) => ["4", "X", "12", "1X"].map((suffix) => ({
  ...form, text: form.plain.replace("TH", `TH${suffix}`),
}))))("retains the full legacy event on malformed $text", (item) => {
  expectUnread(item.input, item.text, "throwTargetForm")
})

it("retains a legacy advance error when the main form is unread", () => {
  const input = row({ EVENT_CD: "2", BAT_DEST_ID: "1", BASE2_RUN_ID: "v9",
    RUN2_DEST_ID: "3", FLD_CD: "3", ERR1_FLD_CD: "1", ERR2_FLD_CD: "9" })
  const legacy = expectUnread(input, "34E1/TH/G34.2-3(E9/THH)", "main:$E$/TH")
  expect(Result.flatMap(legacy, encodeGameEvent)).toEqual(Result.succeed({
    ...batterPlay(bat.FieldedOut, "3"), runners: {
      [origins.Batter]: reached(bases.First),
      [origins.Second]: { ...reached(bases.Third),
        credits: [errorGroup("9", true)] },
    },
  }))
})
