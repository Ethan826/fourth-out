import { Array as Arr, Order, Result, String as Str } from "effect"
import { checkOriginalFile } from "./export-file.ts"
import type { ExportFileFailure, ExportIO } from "./export-io.ts"
import { addExportFile, emptyExportReport, type ExportReport } from
  "./export-report.ts"
import { checkSynthetic } from "./export-synthetic.ts"

/** Reports of a fresh run, with the seasons present in the inventory. */
export interface ExportRun {
  /** All real-game outcomes. */
  readonly real: ExportReport
  /** Outcomes of the three worked fixtures. */
  readonly synthetic: ExportReport
  /** Season identifiers in file order. */
  readonly seasons: ReadonlyArray<string>
}

/** Reset generated output and check every inventory file and worked example. */
export const runExport = (
  io: ExportIO, names: ReadonlyArray<string>, progress: (year: string) => void,
): Result.Result<ExportRun, ExportFileFailure> => {
  const reset = io.reset()
  if (Result.isFailure(reset)) return Result.fail(reset.failure)
  const files = Arr.sort(Arr.filter(names, inventoryName), Order.String)
  const seasons = Arr.dedupe(Arr.map(files, seasonOf))
  const checkSeason = (report: ExportReport, year: string) =>
    checkSeasonFiles(io, report, files, year, progress)
  const real = Arr.reduce(seasons, emptyExportReport, checkSeason)
  const synthetic = addExportFile(emptyExportReport, checkSynthetic(io))
  return Result.succeed({ real, synthetic, seasons })
}

const inventoryName = (name: string) =>
  /^(201[0-9]|2023).*\.EV[AN]$/u.test(name)
const seasonOf = (name: string) => Str.slice(name, 0, 4)

/** The TEAM result applies to every file in this season before progress. */
const checkSeasonFiles = (
  io: ExportIO, report: ExportReport, files: ReadonlyArray<string>,
  year: string, progress: (year: string) => void,
) => {
  const team = io.team(year)
  const inSeason = (name: string) => Str.startsWith(name, year)
  const checkFile = (current: ExportReport, file: string) =>
    addExportFile(current, checkOriginalFile(io, file, year, team))
  const checked = Arr.reduce(Arr.filter(files, inSeason), report, checkFile)
  progress(year)
  return checked
}
