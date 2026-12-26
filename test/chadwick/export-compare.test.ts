import { assert, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { ExportResultKind, LeftOutReason } from "../../src/domain/export.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { checkExport } from "../../tools/chadwick/export-check.ts"
import { addExportFile, emptyExportReport, renderExportReport } from
  "../../tools/chadwick/export-report.ts"
import { afterFields, allowedRunnerCount, occurrencesAt } from "../../tools/chadwick/export-compare.ts"
import { extend, ledgerOf } from "../support/export.ts"
import { ball, between, comment, play, stolenBase, thrown } from "../support/plays.ts"
import { boxFour, signaledWalk } from "../support/worked/section-13-1.ts"
import { prefixA } from "../support/worked/section-13-8.ts"
import { onPrefixY } from "../support/worked/section-13-9.ts"
import { pairedAt, preparedOf, stubRows, withOriginals } from "./export-fixtures.ts"
import { boxRows, prefixRows } from "./export-rows.ts"

const reason = LeftOutReason.enums.ReimportRefused
const omitted = "agreesIncomplete:" + reason
const prefix = () => preparedOf(onPrefixY.O)

it("compares every original column independently, including runner destinations", () => {
  for (const column of [
    "INN_CT", "BAT_HOME_ID", "OUTS_CT", "AWAY_SCORE_CT", "HOME_SCORE_CT",
    "BASE1_RUN_ID", "BASE2_RUN_ID", "BASE3_RUN_ID", "BAT_ID", "PIT_ID",
    "POS2_FLD_ID", "COUNT_TX", "EVENT_CD", "BAT_DEST_ID", "RUN1_DEST_ID",
    "RUN2_DEST_ID", "RUN3_DEST_ID", "EVENT_OUTS_CT", "EVENT_RUNS_CT",
    "GAME_END_FL",
  ]) {
    const originals = prefixRows.map((row, index) => index === 0
      ? { ...row, [column]: "different" } : row)
    const result = checkExport(withOriginals(prefix(), originals), prefixRows)
    expect(result.kind).toBe("differsFromOriginal:" + column)
    expect(result.occurrences.map(({ kind }) => kind))
      .toEqual(["original:" + column])
  }
})

it("checks outsiders' outs before and after each play independently", () => {
  const prepared = prefix()
  const rows = prefixRows.map((row, index) => index === 0
    ? { ...row, OUTS_CT: "1", EVENT_OUTS_CT: "1" } : row)
  const result = checkExport(prepared, rows)
  expect(result.kind).toBe("differsFromReplay:outs")
  expect(result.occurrences.filter(({ kind }) => kind === "replay:outs"))
    .toHaveLength(1)
  expect(result.occurrences.filter(({ kind }) => kind === "replay:after:outs"))
    .toHaveLength(1)
  const afterOnly = prefixRows.map((row, index) => index === 0
    ? { ...row, EVENT_OUTS_CT: "1" } : row)
  expect(checkExport(prepared, afterOnly).kind).toBe("differsFromReplay:after:outs")
})

it("checks the bases left occupied and ignores base destinations on third outs", () => {
  const prepared = preparedOf(boxFour)
  const wrong = boxRows.map((row, index) => index === 6
    ? { ...row, RUN2_DEST_ID: "2" } : row)
  const result = checkExport(prepared, wrong)
  expect(result.kind).toBe("differsFromReplay:after:" + Base.enums.Second)
  const third = pairedAt(prepared, boxRows, 2)
  expect(afterFields({ ...third, row: { ...third.row, BAT_DEST_ID: "3" } }))
    .toEqual([
      { field: "after:outs", derived: "3", stated: "3" },
      { field: "after:battingScore", derived: "0", stated: "0" },
    ])
})

it("accepts the file end flag on a complete export of the unfinished boxFour", () => {
  const prepared = preparedOf(boxFour)
  expect(prepared.export).toMatchObject({ _tag: ExportResultKind.enums.Complete })
  const rows = boxRows.map((row, index) => index === boxRows.length - 1
    ? { ...row, GAME_END_FL: "T" } : row)
  const check = checkExport(prepared, rows)
  expect(check.kind).toBe("agrees")
  expect(check.occurrences).toEqual([])
})

it("still compares the end flag of a complete export when the game ended", () => {
  const prepared = preparedOf(prefixA)
  expect(prepared.export).toMatchObject({ _tag: ExportResultKind.enums.Complete })
  const rows = stubRows(prepared)
  const check = checkExport(prepared, rows)
  expect(check.occurrences).toContainEqual(expect.objectContaining({
    kind: "replay:gameFinished",
    comparison: { field: "gameFinished", derived: "true", stated: "false" },
  }))
  const marked = rows.map((row, index) => index === rows.length - 1
    ? { ...row, GAME_END_FL: "T" } : row)
  expect(checkExport(prepared, marked).occurrences.map(({ kind }) => kind))
    .not.toContain("replay:gameFinished")
})

it("checks finalFields on the last complete row, including the other score", () => {
  const prepared = preparedOf(boxFour)
  const last = pairedAt(prepared, boxRows, 7)
  const final = { ...last.applied.row.after,
    score: { ...last.applied.row.after.score, [Team.enums.HomeTeam]: 2 } }
  expect(occurrencesAt(last, final, false).map(({ kind }) => kind))
    .toContain("replay:homeScore")
})

it("checks a runner play before the held pitch and a signaled walk at 3-1", () => {
  const runner = pairedAt(preparedOf(boxFour), boxRows, 6)
  expect(runner.count).toEqual(Option.some({ balls: 0, strikes: 0 }))
  expect(runner.applied.row.before.plateAppearance.count)
    .toEqual(Option.some({ balls: 1, strikes: 0 }))
  const signal = preparedOf(signaledWalk)
  const award = pairedAt(signal, stubRows(signal), 6)
  expect(award.count).toEqual(Option.some({ balls: 3, strikes: 1 }))
  expect(award.applied.row.before.plateAppearance.count)
    .toEqual(Option.some({ balls: 1, strikes: 1 }))
})

it("uses a batter play's last pitch written on an earlier NP line", () => {
  const prepared = preparedOf(ledgerOf(ball, comment("note"),
    play(BatterResult.enums.Single, "d1")))
  expect(prepared.text).toContain("10,B,NP")
  const paired = pairedAt(prepared, stubRows(prepared), 0)
  expect(paired.count).toEqual(Option.some({ balls: 0, strikes: 0 }))
  expect(paired.heldPitch).toBeUndefined()
})

it("counts a known count with an unknown replay checkpoint as a difference", () => {
  const prepared = preparedOf(ledgerOf(thrown(PitchOutcome.enums.Unknown),
    ball, play(BatterResult.enums.Single, "d1")))
  const paired = pairedAt(prepared, stubRows(prepared), 0)
  expect(paired.count).toEqual(Option.none())
  expect(occurrencesAt({ ...paired, row: { ...paired.row, COUNT_TX: "10" } },
    undefined, false)).toContainEqual(expect.objectContaining({
      kind: "replay:count", comparison: { field: "count", derived: "??", stated: "10" },
    }))
})

it("allows only original runner counts after a newly written, known pitch", () => {
  const prepared = preparedOf(boxFour)
  const runner = pairedAt(prepared, boxRows, 6)
  const original = { ...runner.row, COUNT_TX: "10" }
  expect(allowedRunnerCount({ ...runner, original })).toBe(true)
  expect(allowedRunnerCount({ ...runner, original: { ...original, COUNT_TX: "01" } }))
    .toBe(false)
  expect(allowedRunnerCount({ ...runner, original, heldPitch: undefined })).toBe(false)
  expect(allowedRunnerCount({ ...runner, original: { ...original, COUNT_TX: "??" } }))
    .toBe(false)
  const batter = pairedAt(prepared, boxRows, 7)
  expect(allowedRunnerCount({ ...batter, original })).toBe(false)
  const heldPitch = runner.heldPitch
  assert(heldPitch !== undefined)
  expect(allowedRunnerCount({ ...runner, original, heldPitch: {
    ...heldPitch, row: { ...heldPitch.row, before: {
      ...heldPitch.row.before, plateAppearance: {
        ...heldPitch.row.before.plateAppearance, count: Option.none(),
      },
    } },
  } })).toBe(false)
  const noPitch = preparedOf(ledgerOf(play(BatterResult.enums.Single, "d1"),
    between([stolenBase(Base.enums.Second)])))
  const stolen = pairedAt(noPitch, stubRows(noPitch), 1)
  expect(allowedRunnerCount({ ...stolen, original })).toBe(false)
})

it("checks an incomplete export and only allows the last row's end flag", () => {
  const prepared = withOriginals(prefix(), prefixRows)
  const rows = prefixRows.map((row, index) => index === 3
    ? { ...row, GAME_END_FL: "T" } : row)
  const result = checkExport(prepared, rows)
  expect(result.kind).toBe(omitted)
  expect(result.occurrences).toMatchObject([
    { kind: "original:GAME_END_FL", allowed: "truncatedEnd" },
  ])
  expect(checkExport(prepared, rows.map((row, index) => index === 1
    ? { ...row, RUN1_DEST_ID: "2" } : row)).kind)
    .toBe("differsFromReplay:after:" + Base.enums.First)
  expect(checkExport(prepared, rows.map((row, index) => index === 1
    ? { ...row, GAME_END_FL: "T" } : row)).kind)
    .toBe("differsFromOriginal:GAME_END_FL")
  const noRows = preparedOf(ledgerOf(ball))
  expect(checkExport(noRows, []).kind).toBe("incompleteNothingWritten")
})

it("retains later replay differences and both named allowances after the first difference", () => {
  const prepared = preparedOf(extend(boxFour, thrown(PitchOutcome.enums.Unknown),
    play(BatterResult.enums.IntentionalWalkSignaled, "ripkc001")))
  const originals = boxRows.map((row, index) => index === 0
    ? { ...row, EVENT_CD: "20" } : index === 6 ? { ...row, COUNT_TX: "10" } : row)
  const rows = boxRows.map((row, index) => index === 4
    ? { ...row, BAT_DEST_ID: "2" } : index === 7 ? { ...row, GAME_END_FL: "T" } : row)
  const result = checkExport(withOriginals(prepared, originals), rows)
  expect(result.kind).toBe("differsFromOriginal:EVENT_CD")
  expect(result.occurrences.map(({ kind, allowed }) => [kind, allowed])).toEqual([
    ["original:EVENT_CD", undefined],
    ["replay:after:" + Base.enums.First, undefined],
    ["replay:after:" + Base.enums.Second, undefined],
    ["original:BAT_DEST_ID", undefined],
    ["original:COUNT_TX", "runnerPlayCountAfterPitch"],
    ["original:GAME_END_FL", "truncatedEnd"],
  ])
  const report = addExportFile(emptyExportReport, { games: [result] })
  const rendered = renderExportReport(report, "Real games")
  expect(rendered).toContain("original:EVENT_CD: 1")
  expect(rendered).toContain("replay:after:" + Base.enums.First + ": 1")
  expect(rendered).toContain("runnerPlayCountAfterPitch: 1")
  expect(rendered).toContain("truncatedEnd: 1")
})
