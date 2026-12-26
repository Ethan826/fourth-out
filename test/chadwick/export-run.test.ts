import { assert, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { ExportFileFailure, type ExportIO } from
  "../../tools/chadwick/export-io.ts"
import { runExport } from "../../tools/chadwick/export-run.ts"
import { renderExportReport } from "../../tools/chadwick/export-report.ts"
import { originalFixture } from "./export-fixtures.ts"
import { csv } from "./fixtures.ts"

const failure = (kind: string, path: string) =>
  new ExportFileFailure({ kind, path, detail: "fixture failure" })

const fixture = (resetFailure?: ExportFileFailure, failedSeason?: string) => {
  const trace: Array<string> = []
  const { events, rows } = originalFixture()
  const rowsText = csv(rows)
  const io: ExportIO = {
    reset: () => {
      trace.push("reset")
      return resetFailure === undefined ?
        Result.void : Result.fail(resetFailure)
    },
    team: (year) => {
      trace.push(`team:${year}`)
      return year === failedSeason ?
        Result.fail(failure("teamNotCopied", year)) : Result.void
    },
    read: (path) => {
      trace.push(`read:${path}`)
      return Result.succeed(path.endsWith(".csv") ? rowsText : events)
    },
    write: (path) => {
      trace.push(`write:${path}`)
      return path === "data/export/synthetic/TEAM2023" ?
        Result.fail(failure("teamNotWritten", path)) : Result.void
    },
    run: (folder, year, name) => {
      trace.push(`run:${folder}/${year}/${name}`)
      return Result.fail(failure("cweventFailed", name))
    },
  }
  const progress = (year: string) => {
    trace.push(`progress:${year}`)
  }
  return { io, trace, progress }
}

const names = ["2023Z.EVN", "2019Z.EVN", "2023A.EVA", "2019A.EVA"]

const reads = (name: string) => [
  `read:data/retrosheet/${name}`, `read:data/cwevent/${name}.csv`,
]

const checkedFile = (year: string, name: string) => [
  ...reads(name), `write:data/export/${year}/${name}`,
  `run:${year}/${year}/${name}`,
]

it("checks sorted files and reports progress one season at a time", () => {
  const { io, trace, progress } = fixture()
  const checked = runExport(io, names, progress)
  assert(Result.isSuccess(checked))
  expect(trace).toEqual([
    "reset", "team:2019", ...checkedFile("2019", "2019A.EVA"),
    ...checkedFile("2019", "2019Z.EVN"), "progress:2019",
    "team:2023", ...checkedFile("2023", "2023A.EVA"),
    ...checkedFile("2023", "2023Z.EVN"), "progress:2023",
    "write:data/export/synthetic/TEAM2023",
  ])
  expect(checked.success.seasons).toEqual(["2019", "2023"])
})

it("returns the reset failure before any other export operation", () => {
  const fault = failure("outputResetFailed", "data/export")
  const { io, trace, progress } = fixture(fault)
  const checked = runExport(io, names, progress)
  expect(trace).toEqual(["reset"])
  assert(Result.isFailure(checked))
  expect(checked.failure).toBe(fault)
})

it("reports a failed TEAM copy and checks the next season", () => {
  const { io, trace, progress } = fixture(undefined, "2019")
  const checked = runExport(io, names, progress)
  assert(Result.isSuccess(checked))
  const report = renderExportReport(checked.success.real, "Real games")
  expect(report).toContain("teamNotCopied (2, 50.00%)")
  expect(report).toContain("cweventFailed (2, 50.00%)")
  expect(trace).toEqual([
    "reset", "team:2019", ...reads("2019A.EVA"), ...reads("2019Z.EVN"),
    "progress:2019", "team:2023", ...checkedFile("2023", "2023A.EVA"),
    ...checkedFile("2023", "2023Z.EVN"), "progress:2023",
    "write:data/export/synthetic/TEAM2023",
  ])
})
