// The comparison behind test/lint/fixtures.test.ts, fed hand-made ESLint
// results, so that each rule stated in lint-fixtures/expected.json's
// comment is seen to fail here as well as pass.
import { describe, expect, it } from "@effect/vitest"
import type { Linter } from "eslint"
import {
  type Linted,
  type Notices,
  type Pair,
  type RuleExpectations,
  matchesExactly,
  missingIn,
  noticeProblemsIn,
  parseErrorsIn,
  repeatedClassifications,
} from "../support/lint-report.ts"

const fixture = "src/failing.ts"
const clean = "src/clean.ts"
const ruleId = "example-rule"
const ruleText = "Please fix this"
const noticeText = "The directive was ignored"
const warningSeverity = 1
const errorSeverity = 2
const noticeLine = 3
const wrongLine = 4
const noticeLocation = `${fixture}:${String(noticeLine)}`

const ruleError: Linter.LintMessage = {
  ruleId,
  message: ruleText,
  severity: errorSeverity,
  line: 1,
  column: 1,
}

const notice: Linter.LintMessage = {
  ruleId: null,
  message: noticeText,
  severity: warningSeverity,
  line: noticeLine,
  column: 1,
}

const rules: RuleExpectations = { [fixture]: [[ruleId, "fix this"]] }
const notices: Notices = { [fixture]: [[noticeLine, noticeText]] }

const linted = (...messages: ReadonlyArray<Linter.LintMessage>): Linted => ({
  [fixture]: { messages },
  [clean]: { messages: [] },
})

describe("exact fixture report comparison", () => {
  const first: Pair = [ruleId, ruleText]
  const second: Pair = [ruleId, "Another error"]
  const otherError = { ...ruleError, message: second[1] }
  const containsText = { ...ruleError, message: `Prefix: ${ruleText}` }
  const warning: Linter.LintMessage = {
    ...ruleError,
    severity: warningSeverity,
  }
  const wrongRule = { ...ruleError, ruleId: "other-rule" }

  it.each([
    { name: "equal lists", pairs: [first, second],
      messages: [ruleError, otherError] },
    { name: "equal pairs in another order", pairs: [first, second],
      messages: [otherError, ruleError] },
    { name: "two copies of the same pair", pairs: [first, first],
      messages: [ruleError, { ...ruleError, line: 2 }] },
  ])("accepts $name", ({ pairs, messages }) => {
    expect(matchesExactly(messages, pairs)).toBe(true)
  })

  it.each([
    { name: "a missing pair", pairs: [first, second], messages: [ruleError] },
    { name: "an extra report", pairs: [first],
      messages: [ruleError, otherError] },
    { name: "a message containing the text", pairs: [first],
      messages: [containsText] },
    { name: "a warning", pairs: [first], messages: [warning] },
    { name: "a duplicate reported once", pairs: [first, first],
      messages: [ruleError] },
    { name: "unequal multiplicities of the same pairs",
      pairs: [first, first, second],
      messages: [ruleError, otherError, otherError] },
    { name: "an extra ruleless report", pairs: [first],
      messages: [ruleError, notice] },
    { name: "the same text under another rule", pairs: [first],
      messages: [wrongRule] },
  ])("rejects $name", ({ pairs, messages }) => {
    expect(matchesExactly(messages, pairs)).toBe(false)
  })

  it("rejects overlap even when both must-fail expectations are met", () => {
    const results = linted(ruleError)
    const exact = { [fixture]: [first] }
    expect(missingIn(results, rules)).toEqual([])
    expect(matchesExactly([ruleError], exact[fixture])).toBe(true)
    expect(repeatedClassifications([
      ...Object.keys(rules), ...Object.keys(exact), clean,
    ])).toEqual([fixture])
  })
})

const checkNotices = (results: Linted, expected: Notices = notices) =>
  noticeProblemsIn(results, { rules, notices: expected })

describe("fixture report comparison", () => {
  it("accepts an error with the rule fragment and one exact notice", () => {
    const results = linted(ruleError, notice)
    expect(missingIn(results, rules)).toEqual([])
    expect(checkNotices(results)).toEqual([])
    expect(parseErrorsIn(results)).toEqual([])
  })

  it("rejects a rule pair reported only at severity 1", () => {
    const warning: Linter.LintMessage = {
      ...ruleError,
      severity: warningSeverity,
    }
    expect(missingIn(linted(warning), rules)).toEqual([
      `${fixture}: ${ruleId} "fix this"`,
    ])
  })

  it("rejects a missing notice", () => {
    expect(checkNotices(linted(ruleError))).toEqual([
      `${noticeLocation}: expected one notice, found 0: ${noticeText}`,
    ])
  })

  it("rejects a notice on the wrong line", () => {
    const results = linted(ruleError, { ...notice, line: wrongLine })
    expect(checkNotices(results)).toContain(
      `${noticeLocation}: expected one notice, found 0: ${noticeText}`,
    )
  })

  it("rejects a partial notice message", () => {
    const fragment = "directive was ignored"
    const partial = { [fixture]: [[noticeLine, fragment]] }
    expect(checkNotices(linted(ruleError, notice), partial)).toContain(
      `${noticeLocation}: expected one notice, found 0: ${fragment}`,
    )
  })

  it("rejects two messages matching one notice expectation", () => {
    const results = linted(ruleError, notice, { ...notice, column: 2 })
    expect(checkNotices(results)).toEqual([
      `${noticeLocation}: expected one notice, found 2: ${noticeText}`,
    ])
  })

  it("rejects two expectations claiming the same message", () => {
    const repeated = {
      [fixture]: [[noticeLine, noticeText], [noticeLine, noticeText]],
    }
    expect(checkNotices(linted(ruleError, notice), repeated)).toEqual([
      `${noticeLocation}: notice claimed 2 times: ${noticeText}`,
    ])
  })

  it.each([
    { caseName: "zero line", entry: [0, noticeText] },
    { caseName: "fractional line", entry: [1.5, noticeText] },
    { caseName: "string line", entry: ["3", noticeText] },
    { caseName: "empty message", entry: [noticeLine, ""] },
    { caseName: "extra tuple field", entry: [noticeLine, noticeText, "extra"] },
  ])("rejects a malformed notice with $caseName", ({ entry }) => {
    const results = linted(ruleError, notice)
    expect(checkNotices(results, { [fixture]: [entry] })).toContain(
      `${fixture}: malformed notice expectation`,
    )
  })

  it("rejects a notice expectation for a file outside must-fail", () => {
    const results = { ...linted(ruleError), [clean]: { messages: [notice] } }
    expect(checkNotices(results, { [clean]: [[noticeLine, noticeText]] }))
      .toContain(`${clean}: notices require a must-fail fixture`)
  })

  it("rejects an unexpected notice even in an unlisted file", () => {
    const unlisted = "src/unlisted.ts"
    const results = {
      ...linted(ruleError, notice),
      [unlisted]: { messages: [notice] },
    }
    const location = `${unlisted}:${String(noticeLine)}`
    expect(checkNotices(results)).toEqual([
      `${location}: unexpected ruleless message: ${noticeText}`,
    ])
  })

  it("rejects a fatal message even when the line and text match", () => {
    const fatal: Linter.LintMessage = {
      ...notice,
      fatal: true,
      severity: errorSeverity,
    }
    const results = linted(ruleError, fatal)
    expect(checkNotices(results)).toEqual([
      `${noticeLocation}: expected one notice, found 0: ${noticeText}`,
    ])
    expect(parseErrorsIn(results)).toEqual([
      `${noticeLocation}: ${noticeText}`,
    ])
  })
})
