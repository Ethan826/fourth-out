// Vitest supplies each test's duration in milliseconds. It excludes the
// file and suite hooks. The limit applies even to tests with custom timeouts.
import { Array as Arr, Option, Order, String as Text, pipe } from "effect"
import type { TimingReport } from "./report.ts"

type File = TimingReport["testResults"][number]
type Test = File["assertionResults"][number]

/** Maximum duration in milliseconds, inclusive, under the repository rule. */
const limitMilliseconds = 1_250
/** Core test count when the timing check was introduced. */
const minimumTests = 1_822
/** Number of test timings printed after a pass. */
const summarySize = 5
const passed = "passed"

/** Returns all failures for a report and its expected test file paths. */
export const judge = (
  report: TimingReport,
  expectedFiles: ReadonlyArray<string>,
): ReadonlyArray<string> =>
  Arr.flatten([
    fileCoverage(report, expectedFiles),
    Arr.getSomes([countProblem(report)]),
    Arr.flatMap(report.testResults, fileProblems),
  ])

/** Prints the entry count and up to five longest recorded test durations. */
export const summarize = (report: TimingReport): string => {
  const slowest = pipe(
    report.testResults,
    Arr.flatMap(fileTimings),
    Arr.sortWith((timing) => timing.duration, Order.flip(Order.Number)),
    Arr.take(summarySize),
    Arr.map((timing) => `${milliseconds(timing.duration)} | ${timing.label}`),
  )
  const heading = `Timed ${String(countTests(report))} tests`
  return Arr.join([heading, ...slowest], "\n")
}

const countTests = (report: TimingReport): number =>
  Arr.length(Arr.flatMap(report.testResults, (file) => file.assertionResults))

const countProblem = (report: TimingReport): Option.Option<string> => {
  const count = countTests(report)
  return count < minimumTests
    ? Option.some(belowFloor(count))
    : Option.none()
}

const belowFloor = (count: number): string =>
  `Expected at least ${String(minimumTests)} tests, found ${String(count)}`

const fileCoverage = (
  report: TimingReport,
  expectedFiles: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const reported = Arr.map(report.testResults, (file) => file.name)
  const reportedSet = new Set(reported)
  const expectedSet = new Set(expectedFiles)
  const missing = Arr.filter(expectedFiles, (name) => !reportedSet.has(name))
  const unexpected = Arr.filter(reported, (name) => !expectedSet.has(name))
  return Arr.appendAll(
    Arr.map(missing, (name) => `Missing test file ${name}`),
    Arr.map(unexpected, (name) => `Unexpected test file ${name}`),
  )
}

const fileProblems = (file: File): ReadonlyArray<string> => {
  const status = file.status === passed
    ? Option.none()
    : Option.some(withMessages(`${file.name} | file status ${file.status}`,
      [file.message]))
  const tests = Arr.flatMap(file.assertionResults,
    (test) => testProblems(file.name, test))
  return Arr.appendAll(Arr.getSomes([status]), tests)
}

const testProblems = (file: string, test: Test): ReadonlyArray<string> => {
  const label = testLabel(file, test)
  const status = test.status === passed
    ? Option.none()
    : Option.some(withMessages(`${label} | test status ${test.status}`,
      test.failureMessages))
  const timing = Option.match(Option.fromNullishOr(test.duration), {
    onNone: () => missingDuration(label, test.status),
    onSome: (duration) => slowDuration(label, duration),
  })
  return Arr.getSomes([status, timing])
}

const withMessages = (label: string, messages: ReadonlyArray<string>): string =>
  Arr.join([label, ...Arr.filter(messages, Text.isNonEmpty)], "\n")

const missingDuration = (label: string, status: string) =>
  status === passed ? Option.some(`${label} | missing duration`) : Option.none()

const slowDuration = (label: string, duration: number) =>
  duration > limitMilliseconds
    ? Option.some(`${label} | ${milliseconds(duration)} exceeds ${limitText}`)
    : Option.none()

const milliseconds = (duration: number): string => `${String(duration)} ms`
const limitText = milliseconds(limitMilliseconds)

const testLabel = (file: string, test: Test): string =>
  `${file} | ${test.fullName}`

const fileTimings = (file: File) =>
  Arr.getSomes(Arr.map(file.assertionResults, (test) =>
    Option.map(Option.fromNullishOr(test.duration), (duration) => ({
      label: testLabel(file.name, test),
      duration,
    }))))
