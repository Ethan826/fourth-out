import { Result } from "effect"
import { describe, expect, it } from "vitest"
import { judge, summarize } from "../../tools/timing/judge.ts"
import { decodeReport, readReport } from "../../tools/timing/report.ts"
import type { TimingReport } from "../../tools/timing/report.ts"

type File = TimingReport["testResults"][number]
type Test = File["assertionResults"][number]

const first = "/checkout/test/domain/first.test.ts"
const second = "/checkout/test/features/second.test.ts"
const outside = "/checkout/test/domainx/unexpected.test.ts"
const floor = 1_822

const timed = (fullName: string, duration: number): Test =>
  ({ fullName, duration, status: "passed", failureMessages: [] })

const file = (name: string, assertionResults: ReadonlyArray<Test>): File =>
  ({ name, assertionResults, status: "passed", message: "" })

const passing = (count: number): ReadonlyArray<Test> =>
  Array.from({ length: count },
    (_, index) => timed(`passing ${String(index)}`, 0))

const reportWith = (...testResults: ReadonlyArray<File>): TimingReport =>
  ({ testResults })

const reportOf = (count: number): TimingReport =>
  reportWith(file(first, passing(count)))

const withInvalidTest = (fields: object): string =>
  JSON.stringify({
    testResults: [{
      ...file(first, []),
      assertionResults: [{ ...timed("suite case", 0), ...fields }],
    }],
  })

describe("timing problems", () => {
  it("compares milliseconds before rounding and accepts the limit", () => {
    const report = reportWith(file(first, [
      ...passing(floor - 2),
      timed("suite at limit", 1_250),
      timed("suite above limit", 1_250.4),
    ]))
    expect(judge(report, [first])).toEqual([
      `${first} | suite above limit | 1250.4 ms exceeds 1250 ms`,
    ])
  })

  it("reports every slow test with its own file and full name", () => {
    const report = reportWith(
      file(first, [...passing(floor - 3),
        timed("one suite first case", 1_350),
        timed("one suite second case", 1_260),
      ]),
      file(second, [timed("other suite case", 1_410)]),
    )
    expect(judge(report, [first, second])).toEqual([
      `${first} | one suite first case | 1350 ms exceeds 1250 ms`,
      `${first} | one suite second case | 1260 ms exceeds 1250 ms`,
      `${second} | other suite case | 1410 ms exceeds 1250 ms`,
    ])
  })

  it("reports failed, skipped, todo and pending tests", () => {
    const report = reportWith(file(first, [
      ...passing(floor - 4),
      { fullName: "suite fails", status: "failed",
        failureMessages: ["first error", "second error"] },
      { fullName: "suite skips", status: "skipped", failureMessages: [] },
      { fullName: "suite todo", status: "todo", failureMessages: [] },
      { fullName: "suite pending", status: "pending", failureMessages: [] },
    ]))
    expect(judge(report, [first])).toEqual([
      `${first} | suite fails | test status failed\nfirst error\nsecond error`,
      `${first} | suite skips | test status skipped`,
      `${first} | suite todo | test status todo`,
      `${first} | suite pending | test status pending`,
    ])
  })

  it("reports a file that fails to load before it discovers any tests", () => {
    const broken = { ...file(second, []), status: "failed",
      message: "Cannot resolve import ./missing.ts" }
    const report = reportWith(file(first, passing(floor)), broken)
    expect(judge(report, [first, second])).toEqual([
      `${second} | file status failed\nCannot resolve import ./missing.ts`,
    ])
  })

  it("requires every passed test to have a duration, which can be zero", () => {
    const report = reportWith(file(first, [
      ...passing(floor - 3),
      { ...timed("suite null time", 0), duration: null },
      { fullName: "suite absent time", status: "passed", failureMessages: [] },
      timed("suite zero time", 0),
    ]))
    expect(judge(report, [first])).toEqual([
      `${first} | suite null time | missing duration`,
      `${first} | suite absent time | missing duration`,
    ])
  })

  it("counts test entries even when the report claims a higher total", () => {
    const below = reportOf(1_821)
    const claimed = JSON.stringify({ ...below, numTotalTests: 1_822 })
    const problem = ["Expected at least 1822 tests, found 1821"]
    expect(judge(below, [first])).toEqual(problem)
    expect(judge(reportOf(1_822), [first])).toEqual([])
    const judged = Result.map(decodeReport(claimed),
      (report) => judge(report, [first]))
    expect(judged).toEqual(Result.succeed(problem))
  })

  it("reports a missing expected file even at the test floor", () => {
    expect(judge(reportOf(floor), [first, second]))
      .toEqual([`Missing test file ${second}`])
  })

  it("reports an unexpected file alongside all expected files", () => {
    const report = reportWith(file(first, passing(floor - 1)),
      file(outside, [timed("unexpected case", 0)]))
    expect(judge(report, [first])).toEqual([`Unexpected test file ${outside}`])
  })
})

describe("reading the timing report", () => {
  it("refuses an absent report", () => {
    const path = "tools/timing/report.ts/missing.json"
    const outcome = readReport(path)
    expect(outcome).toEqual(Result.fail(`Cannot read Vitest report at ${path}`))
  })

  it("refuses text that is not JSON", () => {
    expect(decodeReport("not JSON"))
      .toEqual(Result.fail("Invalid Vitest report JSON"))
  })

  it("requires the testResults field", () => {
    expect(decodeReport("{}")).toEqual(Result.fail(
      'Invalid Vitest report fields\nMissing key\n  at ["testResults"]',
    ))
  })

  const testPath = '  at ["testResults"][0]["assertionResults"][0]'

  it("requires a test status", () => {
    const outcome = decodeReport(withInvalidTest({ status: undefined }))
    expect(outcome).toEqual(Result.fail(
      `Invalid Vitest report fields\nMissing key\n${testPath}["status"]`,
    ))
  })

  it("refuses a negative duration", () => {
    const outcome = decodeReport(withInvalidTest({ duration: -1 }))
    expect(outcome).toEqual(Result.fail([
      "Invalid Vitest report fields",
      "Expected a value greater than or equal to 0",
      `${testPath}["duration"]`,
    ].join("\n")))
  })

  it("refuses a numeric string as a duration", () => {
    const outcome = decodeReport(withInvalidTest({ duration: "5" }))
    expect(outcome).toEqual(Result.fail([
      "Invalid Vitest report fields",
      "Expected number | null",
      `${testPath}["duration"]`,
    ].join("\n")))
  })
})

it("prints the five slowest tests in descending order across files", () => {
  const report = reportWith(
    file(first, [timed("fourth", 4), timed("short", 1), timed("fastest", 0),
      timed("slowest", 9.5)]),
    file(second, [timed("third case", 5), timed("second case", 8),
      timed("fifth", 3)]),
  )
  expect(summarize(report)).toBe([
    "Timed 7 tests",
    `9.5 ms | ${first} | slowest`,
    `8 ms | ${second} | second case`,
    `5 ms | ${second} | third case`,
    `4 ms | ${first} | fourth`,
    `3 ms | ${second} | fifth`,
  ].join("\n"))
})
