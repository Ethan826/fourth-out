import { assert, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { LeftOutReason } from "../../src/domain/export.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { prepareGame, prepareOriginal, omissionCounts, checkExport } from "../../tools/chadwick/export-check.ts"
import { checkOriginalFile } from "../../tools/chadwick/export-file.ts"
import { ExportFileFailure, type ExportIO } from "../../tools/chadwick/export-io.ts"
import { checkGame } from "../../tools/chadwick/game.ts"
import { addExportFile, emptyExportReport, renderExportReport } from
  "../../tools/chadwick/export-report.ts"
import { runExport } from "../../tools/chadwick/export-run.ts"
import { extend, header, ledgerOf } from "../support/export.ts"
import { comment, strikeout } from "../support/plays.ts"
import { gameOf } from "../support/step-rows.ts"
import { prefixA } from "../support/worked/section-13-8.ts"
import { onPrefixY } from "../support/worked/section-13-9.ts"
import { csv } from "./fixtures.ts"
import { originalFixture, preparedOf, recordsOf, withOriginals } from "./export-fixtures.ts"
import { prefixRows } from "./export-rows.ts"

it("keeps the checker refusal ahead of header or projection", () => {
  const records = recordsOf("id,TEST2023001")
  const { result: checked } = checkGame(records, [], 2023)
  const prepared = prepareOriginal(records, checked, undefined, [])
  expect(prepared).toMatchObject(Result.fail({ kind: checked.kind }))
})

it("names projection and encoding refusals with tags and record index", () => {
  const inconsistent = gameOf(ledgerOf(strikeout("d9")))
  expect(prepareGame(inconsistent, header)).toMatchObject(Result.fail({
    kind: "projectionRefused:ExportOfInconsistentGame",
  }))
  const refused = gameOf(ledgerOf(comment('a "quoted" comment')))
  expect(prepareGame(refused, header)).toMatchObject(Result.fail({
    kind: "encodeRefused:RetrosheetFieldRefused",
    detail: { recordIndex: 27, field: "text" },
  }))
})

it("tallies two reasons and event kinds, including a complete export omission", () => {
  const incomplete = preparedOf(extend(onPrefixY.O, strikeout("bumba001")))
  const counts = omissionCounts(incomplete.game, incomplete.export)
  expect(counts).toEqual({
    ["reason:" + LeftOutReason.enums.ReimportRefused]: 2,
    ["reason:" + LeftOutReason.enums.ReimportStateDiffers]: 1,
    ["event:" + GameEventKind.enums.Pitch]: 1,
    ["event:" + GameEventKind.enums.BatterPlay]: 2,
  })
  const complete = preparedOf(prefixA)
  expect(omissionCounts(complete.game, complete.export)).toEqual({
    ["reason:" + LeftOutReason.enums.NotInSubset]: 1,
    ["event:" + GameEventKind.enums.GameCalled]: 1,
  })
})

const failure = (kind: string, path: string) =>
  Result.fail(new ExportFileFailure({ kind, path, detail: "fixture failure" }))

const fileFixture = () => {
  const { events, rows } = originalFixture()
  const files = new Map<string, string>()
  const invocations: Array<string> = []
  const io: ExportIO = {
    reset: () => {
      for (const path of files.keys()) {
        if (path.startsWith("data/export")) files.delete(path)
      }
      return Result.void
    },
    read: (path, kind) => {
      const data = files.get(path)
      return data === undefined ? failure(kind, path) : Result.succeed(data)
    },
    write: (path, text) => {
      files.set(path, text)
      return Result.void
    },
    team: () => Result.void,
    run: (_, __, name) => {
      invocations.push(name)
      return name === "failed.EVA" ? failure("cweventFailed", name) :
        Result.succeed(csv(rows))
    },
  }
  return { io, files, invocations, events, csvText: csv(rows) }
}

it("isolates missing and malformed original CSVs and failed Chadwick runs", () => {
  const { io, files, invocations, events, csvText } = fileFixture()
  const cases = [
    ["missing.EVA", "originalCsvNotRead"],
    ["malformed.EVA", "originalCsvMalformed"],
    ["failed.EVA", "cweventFailed"],
  ]
  for (const [name, kind] of cases) {
    assert(name !== undefined)
    files.set("data/retrosheet/" + name, events)
    files.set("data/retrosheet/normal.EVA", events)
    files.set("data/cwevent/normal.EVA.csv", csvText)
    if (name === "malformed.EVA") {
      files.set("data/cwevent/" + name + ".csv", csvText + "\nmalformed")
    }
    if (name === "failed.EVA") files.set("data/cwevent/" + name + ".csv", csvText)
    const failed = checkOriginalFile(io, name, "2023", Result.void)
    expect(failed).toMatchObject({ failure: { kind }, games: [{
      game: "TEST2023001", kind,
    }] })
    const next = checkOriginalFile(io, "normal.EVA", "2023", Result.void)
    expect(next.failure).toBeUndefined()
    expect(next.games).toHaveLength(1)
  }
  expect(invocations).toEqual(["normal.EVA", "normal.EVA", "failed.EVA", "normal.EVA"])
})

it("fails before projection when the header is missing after checker agreement", () => {
  const { io, files, events, csvText, invocations } = fileFixture()
  for (const bad of [
    events.replace("info,date,2023/06/27\n", ""),
    events.replace("2023/06/27", "2023/02/29"),
    events.replace("info,number,0\n", ""),
    events.replace("info,number,0", "info,number,3"),
  ]) {
    files.set("data/retrosheet/bad.EVA", bad)
    files.set("data/cwevent/bad.EVA.csv", csvText)
    expect(checkOriginalFile(io, "bad.EVA", "2023", Result.void).games)
      .toMatchObject([{ kind: "headerNotRead" }])
  }
  expect(invocations).toEqual([])
})

it("resets failed-run CSV output before starting a new inventory check", () => {
  const { io, files, events, csvText } = fileFixture()
  const name = "2023TEST.EVA"
  const generated = "data/export-cwevent/2023/" + name + ".csv"
  files.set("data/retrosheet/" + name, events)
  files.set("data/cwevent/" + name + ".csv", csvText)
  const failed: ExportIO = {
    ...io,
    run: (folder, _, file) => {
      if (folder === "2023" && file === name) files.set(generated, csvText)
      return failure("cweventFailed", file)
    },
  }
  const first = runExport(failed, [name], () => undefined)
  assert(Result.isSuccess(first))
  expect(renderExportReport(first.success.real, "Real games")).toContain("cweventFailed (1, 100.00%)")
  expect(files.has(generated)).toBe(true)
  const next: ExportIO = {
    ...io, run: (folder, _, file) => {
      if (folder === "2023" && file === name) expect(files.has(generated)).toBe(false)
      return failure("cweventFailed", file)
    },
  }
  const second = runExport(next, [name], () => undefined)
  assert(Result.isSuccess(second))
  expect(renderExportReport(second.success.real, "Real games")).toContain("cweventFailed (1, 100.00%)")
})

it("reports the inventory exactly once and includes all comparison evidence", () => {
  const prepared = withOriginals(preparedOf(onPrefixY.O), prefixRows)
  const changed = prefixRows.map((row, index) => index === 0
    ? { ...row, EVENT_CD: "3" } : row)
  const difference = checkExport(prepared, changed)
  const clean = checkExport(prepared, prefixRows)
  const results = [{ ...difference, game: "one" }, { ...clean, game: "two" },
    { ...clean, game: "three" }]
  const report = addExportFile(emptyExportReport, { games: results })
  const rendered = renderExportReport(report, "Real games")
  expect(rendered).toContain("Games read: 3")
  expect(rendered).toContain("differsFromOriginal:EVENT_CD (1, 33.33%)")
  expect(rendered).toContain("agreesIncomplete:" + LeftOutReason.enums.ReimportRefused +
    " (2, 66.67%)")
  expect(rendered).toContain("reason:" + LeftOutReason.enums.ReimportRefused + ": 6")
  expect(rendered).toContain("event:" + GameEventKind.enums.Pitch + ": 3")
  const inventory = rendered.split("### All games")[1]
  expect(inventory?.trim().split("\n\n")).toEqual(results.map(({ game, kind }) =>
    "- " + game + ": " + kind))
  expect(difference.detail).toMatchObject({
    comparison: { field: "EVENT_CD", derived: "20", stated: "3" },
    evidence: { game: prepared.id, originalEventId: "1", exportedEventId: "1",
      originalLine: "original 0", exportedLine: "play,1,0,d1,00,,S8" },
  })
  expect(difference.occurrences[0]?.evidence.sources).toHaveLength(1)
  for (const field of ["originalEventId", "exportedEventId", "originalLine",
    "exportedLine", "sources", "derived", "stated"]) {
    expect(rendered).toContain('"' + field + '"')
  }
})
