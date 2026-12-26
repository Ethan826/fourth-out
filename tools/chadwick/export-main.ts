import { readdirSync } from "node:fs"
import { exit } from "node:process"
import { Array as Arr, Result } from "effect"
import { exportIO, chadwickVersion } from "./export-io.ts"
import { exportReport } from "./export-report.ts"
import { runExport, type ExportRun } from "./export-run.ts"

const started = Date.now()
const progress = (year: string) => {
  console.log(`Checked ${year}`)
}
const writeReport = ({ real, synthetic, seasons }: ExportRun) => {
  const version = chadwickVersion()
  const seconds = (Date.now() - started) / 1000
  const text = exportReport(real, synthetic, Arr.join(seasons, ", "),
    version, seconds)
  return exportIO.write("data/export-cwevent/report.md", text)
}
const checked = runExport(exportIO, readdirSync("data/retrosheet"), progress)
const written = Result.flatMap(checked, writeReport)
if (Result.isFailure(written)) {
  console.error(written.failure)
  exit(1)
}
