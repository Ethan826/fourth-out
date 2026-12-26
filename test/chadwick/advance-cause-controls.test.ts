import { assert, expect, it } from "@effect/vitest"
import { Equal, Record as Rec, Result, String as Str } from "effect"
import { PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import { RunnerPlayKind } from "../../src/domain/plays.ts"
import type { GameState } from "../../src/domain/state.ts"
import { applyPlay } from "../../tools/chadwick/play.ts"
import { previewEvent } from "../../tools/chadwick/replay.ts"
import { checkFile, report } from "../../tools/chadwick/report.ts"
import { tallySum } from "../../tools/chadwick/tally.ts"
import { translate, translateLegacy } from "../../tools/chadwick/translate.ts"
import { auditCredits, creditPlay } from "../../tools/chadwick/credit-check.ts"
import { Untranslated } from "../../tools/chadwick/problem.ts"
import { csv, expectEvent, row, setupText } from "./fixtures.ts"
import { expectEquivalent, home, part, reached, runnerPlay } from
  "./cause-fixtures.ts"
import { withRunners } from "./text-fixtures.ts"

const bases = PlateBase.enums
const origins = RunnerOrigin.enums
const runner = RunnerPlayKind.enums

it.each([
  { text: "WP.2-3", origin: origins.Second, base: 2, dest: "3",
    target: bases.Third },
  { text: "WP.1-2(WP)", origin: origins.First, base: 1, dest: "2",
    target: bases.Second },
])("retains the plain wild pitch $text", (item) => {
  const { replay, before } = withRunners([item.base], 0)
  const destination = Str.ReducerConcat.combineAll([
    "RUN", String(item.base), "_DEST_ID",
  ])
  const input = { ...before, EVENT_CD: "9", WP_FL: "T",
    [destination]: item.dest }
  const counts = expectEvent(input, item.text, { ...runnerPlay,
    parts: [part(runner.WildPitch)],
    runners: { [item.origin]: reached(item.target) },
  })
  expect(counts).toEqual(Rec.empty())
  expectEquivalent(replay, input, item.text)
})

it.each([
  { text: "SB2.3-H", flag: "T", other: "F" },
  { text: "SB2.3-H(WP)", flag: "T", other: "T" },
  { text: "SB2.3-H(PB)", flag: "T", other: "F" },
  { text: "SB2.3-2(WP)", flag: "T", other: "F" },
  { text: "SB2.3XH(WP)", flag: "T", other: "F" },
  { text: "SB3.3-H(WP)", flag: "T", other: "F" },
])("retains the previous reading of $text with flags $flag/$other", (item) => {
  const input = row({ EVENT_CD: "4", BASE1_RUN_ID: "v2", BASE3_RUN_ID: "v1",
    RUN1_DEST_ID: "2", RUN3_DEST_ID: "4", RUN1_SB_FL: "T", EVENT_RUNS_CT: "1",
    WP_FL: item.flag, PB_FL: item.other })
  const { value: old, tally: oldCounts } = translateLegacy(input, item.text, false)
  const { value: next, tally: newCounts } = translate(input, item.text, false)
  const expected = Result.map(old, (event) => creditPlay(event, item.text))
  expect(next).toEqual(Result.map(expected, (play) => play.event))
  const audit = Result.map(expected, (play) => auditCredits(play, input, item.text))
  const expectedCounts = Result.isSuccess(audit) ?
    tallySum.combine(oldCounts, audit.success.tally) : oldCounts
  expect(newCounts).toEqual(expectedCounts)
  expect(newCounts["read:advanceCause:WP"]).toBeUndefined()
  expect(newCounts["read:advanceCause:PB"]).toBeUndefined()
  if (item.other === "T") expect(next).toMatchObject({
    failure: { detail: "wildPitchAndPassedBall" },
  })
})

it("does not invent a cause for an unmarked crossing", () => {
  const { replay, before } = withRunners([3, 1], 0)
  const input = { ...before, EVENT_CD: "4", RUN1_SB_FL: "T",
    RUN1_DEST_ID: "2", RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1" }
  const counts = expectEvent(input, "SB2.3-H", { ...runnerPlay,
    parts: [{ ...part(runner.StolenBase), base: bases.Second }],
    runners: { [origins.First]: reached(bases.Second),
      [origins.Third]: home() },
  })
  expect(counts).toEqual(Rec.empty())
  expectEquivalent(replay, input, "SB2.3-H")
})

it("keeps the old readings when the third strike is ineligible", () => {
  const { replay, cursor, before } = withRunners([1], 1)
  const input = { ...before, EVENT_CD: "3", RUN1_SB_FL: "T", WP_FL: "T",
    RUN1_DEST_ID: "2", BAT_DEST_ID: "1", COUNT_TX: "02", PITCH_SEQ_TX: "CCS" }
  const prior = replay.events.length
  const played = applyPlay(replay, cursor, input, "K+SB2.B-1(WP)")
  expect(played.problem)
    .toMatchObject({ value: { kind: "stepRefused:BatterMayNotRun" } })
  expect(played.replay.events).toHaveLength(prior + 3)
  expect(played.tally).toEqual({
    "read:pitchExtension": 1, "read:pitchItem:C": 2,
    "read:pitchItem:S": 1, creditsAgree: 1, advanceCauseKept: 1 })
})

it.each([
  { reason: "the previews derive different states",
    previous: (state: GameState) => Result.succeed({ ...state, outs: 1 }) },
  { reason: "the previous preview refuses the play",
    previous: () => Result.fail(new Untranslated({ detail: "syntheticRefusal" })) },
])("keeps the credited legacy event when $reason", (item) => {
  const { replay, before } = withRunners([3, 1], 0)
  const input = { ...before, EVENT_CD: "4", RUN1_SB_FL: "T", WP_FL: "T",
    RUN1_DEST_ID: "2", RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1" }
  const text = "SB2.3-H(WP)"
  const old = translateLegacy(input, text, false).value
  assert(Result.isSuccess(old))
  const credited = creditPlay(old.success, text).event
  const next = translate(input, text, false).value
  assert(Result.isSuccess(next))
  expect(next.success).not.toEqual(credited)
  const proposed = previewEvent(replay, next.success)
  assert(Result.isSuccess(proposed))
  const preview = (event: GameEvent) => Equal.equals(event, credited) ?
    item.previous(proposed.success) : proposed
  const { value, tally: counts } = translate(input, text, false, preview)
  expect(value)
    .toEqual(Result.succeed(credited))
  expect(counts).toEqual({ "read:advance:WP": 1, creditsAgree: 1,
    advanceCauseKept: 1 })
})

it("reports the cause by event number and file line", () => {
  const text = Str.ReducerConcat.combineAll([setupText(), "\n",
    "play,1,0,v1,??,X,T\nplay,1,0,v2,??,X,S\n",
    "play,1,0,v3,??,,SB2.3-H(WP)(NR)"])
  const rows = [row({ EVENT_CD: "22", BAT_DEST_ID: "3", PITCH_SEQ_TX: "X" }),
    row({ EVENT_ID: "2", EVENT_CD: "20", BAT_ID: "v2", BAT_DEST_ID: "1",
      BASE3_RUN_ID: "v1", RUN3_DEST_ID: "3", PITCH_SEQ_TX: "X" }),
    row({ EVENT_ID: "3", EVENT_CD: "4", BAT_ID: "v3", BASE1_RUN_ID: "v2",
      BASE3_RUN_ID: "v1", RUN1_SB_FL: "T", RUN1_DEST_ID: "2", RUN3_DEST_ID: "4",
      EVENT_RUNS_CT: "1", WP_FL: "T" })]
  const result = checkFile(text, csv(rows), 2023)[0]
  assert(result !== undefined)
  expect(result.counts["read:advanceCause:WP"]).toBe(1)
  expect(result.uses).toContainEqual(expect.stringMatching(
    /^3\/25 .*read:advanceCause:WP=1/u))
  expect(report([result], "2023", "0.12.0")).toContain("read:advanceCause:WP=1")
})
