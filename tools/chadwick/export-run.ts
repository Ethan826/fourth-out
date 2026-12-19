import { Result } from "effect"
import { checkOriginalFile } from "./export-file.ts"
import type { ExportFileFailure, ExportIO } from "./export-io.ts"
import { ExportReport } from "./export-report.ts"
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
  const files = names.filter((name) =>
    /^(201[0-9]|2023).*\.EV[AN]$/u.test(name)).sort()
  const seasons = [...new Set(files.map((name) => name.slice(0, 4)))]
  const real = new ExportReport()
  const synthetic = new ExportReport()
  for (const year of seasons) {
    const team = io.team(year)
    for (const file of files.filter((name) => name.startsWith(year))) {
      real.add(checkOriginalFile(io, file, year, team))
    }
    progress(year)
  }
  synthetic.add(checkSynthetic(io))
  return Result.succeed({ real, synthetic, seasons })
}
