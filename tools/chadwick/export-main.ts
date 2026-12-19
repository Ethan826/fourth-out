import { readdirSync } from "node:fs"
import { Result } from "effect"
import { exportIO, chadwickVersion } from "./export-io.ts"
import { exportReport } from "./export-report.ts"
import { runExport } from "./export-run.ts"

const started = Date.now()
const checked = runExport(exportIO, readdirSync("data/retrosheet"),
  (year) => { console.log("Checked " + year) })
if (Result.isFailure(checked)) {
  console.error(checked.failure)
  process.exitCode = 1
} else {
  const { real, synthetic, seasons } = checked.success
  const version = chadwickVersion()
  const seconds = (Date.now() - started) / 1000
  const written = exportIO.write("data/export-cwevent/report.md",
    exportReport(real, synthetic, seasons.join(", "), version, seconds))
  if (Result.isFailure(written)) {
    console.error(written.failure)
    process.exitCode = 1
  }
}
