import { readFileSync } from "node:fs"
import { Result, Schema } from "effect"

const Test = Schema.Struct({
  /** Test name with its enclosing suite names, as reported by Vitest. */
  fullName: Schema.String,
  /** Vitest status. Only passed tests satisfy the timing check. */
  status: Schema.String,
  /** Milliseconds, omitted or null if Vitest did not record a time. */
  duration: Schema.optionalKey(Schema.NullOr(
    Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  )),
  /** Vitest error text for this test, empty when there are no errors. */
  failureMessages: Schema.Array(Schema.String),
})

const File = Schema.Struct({
  /** Absolute path supplied by Vitest. */
  name: Schema.String,
  /** Vitest's status for the whole file, including load failures. */
  status: Schema.String,
  /** File error text, empty when Vitest has no file error to report. */
  message: Schema.String,
  /** Tests discovered in this file, possibly empty after a load failure. */
  assertionResults: Schema.Array(Test),
})

const Report = Schema.Struct({
  /** All files Vitest included in the report, with their test entries. */
  testResults: Schema.Array(File),
})

/** Report fields used by the timing check, from Vitest's JSON reporter. */
export type TimingReport = typeof Report.Type

const Json = Schema.fromJsonString(Schema.Unknown)
const parseJson = Schema.decodeUnknownResult(Json)
const decodeFields = Schema.decodeUnknownResult(Report, { errors: "all" })

/** Decodes the reporter's JSON and diagnoses invalid JSON or report fields. */
export const decodeReport = (
  text: string,
): Result.Result<TimingReport, string> =>
  Result.gen(function* () {
    const json = yield* Result.mapError(parseJson(text),
      () => "Invalid Vitest report JSON")
    return yield* Result.mapError(decodeFields(json),
      (error) => `Invalid Vitest report fields\n${error.message}`)
  })

/** Reads and decodes a JSON report, with a diagnostic on either failure. */
export const readReport = (path: string): Result.Result<TimingReport, string> =>
  Result.gen(function* () {
    const text = yield* Result.try({
      try: () => readFileSync(path, "utf8"),
      catch: () => `Cannot read Vitest report at ${path}`,
    })
    return yield* Result.mapError(decodeReport(text),
      (error) => `${error}\nReport path: ${path}`)
  })
