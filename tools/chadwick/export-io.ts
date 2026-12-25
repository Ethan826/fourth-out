import { Data, Result, String as Str } from "effect"
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { spawnSync } from "node:child_process"

/** A failed file operation, with the file and the observed failure. */
export class ExportFileFailure extends Data.TaggedError("ExportFileFailure")<{
  /** Named file-level result from ruling 10. */
  readonly kind: string
  /** Path of the affected file or directory. */
  readonly path: string
  /** Diagnostic from the operating system or Chadwick. */
  readonly detail: string
}> {}

/** File operations used by the round-trip runner. */
export interface ExportIO {
  /** Clear both generated trees and create the output roots. */
  readonly reset: () => Result.Result<void, ExportFileFailure>
  /** Read an entire text file, with the caller's named failure kind. */
  readonly read: (path: string, kind: string) => Result.Result<string, ExportFileFailure>
  /** Write a generated text file inside data. */
  readonly write: (path: string, text: string) => Result.Result<void, ExportFileFailure>
  /** Copy a season's TEAM file into its generated directory. */
  readonly team: (year: string) => Result.Result<void, ExportFileFailure>
  /** Run Chadwick against the named file in its generated directory. */
  readonly run: (folder: string, year: string, name: string) =>
    Result.Result<string, ExportFileFailure>
}

const attempt = <A>(path: string, kind: string, operation: () => A) =>
  Result.try({
    try: operation,
    catch: (error) => new ExportFileFailure({ kind, path, detail: String(error) }),
  })

/** Reset generated output before any file is written or read. */
const reset = () => attempt("data/export", "outputResetFailed", () => {
  rmSync("data/export", { recursive: true, force: true })
  rmSync("data/export-cwevent", { recursive: true, force: true })
  mkdirSync("data/export", { recursive: true })
  mkdirSync("data/export-cwevent", { recursive: true })
})

const write = (path: string, text: string, kind = "exportFileNotWritten") =>
  attempt(path, kind, () => {
    mkdirSync(path.slice(0, path.lastIndexOf("/")), { recursive: true })
    writeFileSync(path, text)
  })

const team = (year: string) => {
  const source = `data/retrosheet/TEAM${year}`
  const target = `data/export/${year}`
  return attempt(source, "teamNotCopied", () => {
    mkdirSync(target, { recursive: true })
    copyFileSync(source, `${target}/TEAM${year}`)
  })
}

/** Maximum captured CSV size in bytes, comfortably above a season file. */
const csvBufferBytes = 64 * 1024 * 1024

const run = (folder: string, year: string, name: string) => {
  const directory = `data/export/${folder}`
  const path = `${directory}/${name}`
  const process = spawnSync("cwevent",
    ["-n", "-y", year, "-f", "0-96", "-x", "0-66", name],
    { cwd: directory, encoding: "utf8", maxBuffer: csvBufferBytes })
  if (process.status !== 0 || process.stdout === Str.empty) {
    return Result.fail(new ExportFileFailure({
      kind: "cweventFailed", path,
      detail: Str.ReducerConcat.combineAll([
        `${String(process.status)} `, process.stderr, String(process.error),
      ]),
    }))
  }
  const csvPath = `data/export-cwevent/${folder}/${name}.csv`
  return Result.flatMap(write(csvPath, process.stdout, "exportCsvNotWritten"),
    () => attempt(csvPath, "exportCsvNotRead", () => readFileSync(csvPath, "utf8")))
}

/** Version of the program actually invoked by this run. */
export const chadwickVersion = (): string => {
  const output = spawnSync("cwevent", ["-h"], {
    cwd: "data", encoding: "utf8", maxBuffer: csvBufferBytes,
  })
  const version = /Chadwick expanded event descriptor, version ([^\s]+)/u
    .exec(Str.ReducerConcat.combineAll([output.stdout, output.stderr]))
  return version?.[1] ?? "version unavailable"
}

/** Live file and process capabilities for the local check. */
export const exportIO: ExportIO = {
  reset, write, team, run,
  read: (path, kind) => attempt(path, kind, () => readFileSync(path, "utf8")),
}
