import { Array as Arr, Filter, Record as Rec } from "effect"
import type { Linter } from "eslint"

type Message = Linter.LintMessage

/** ESLint messages keyed by path relative to the fixture directory. */
export type Linted = Readonly<Record<string, {
  readonly messages: ReadonlyArray<Message>
}>>

/** The rule ID and expected message or fragment for a severity 2 report. */
export type Pair = readonly [string, string]

/** Every must-fail path and its required rule reports. */
export type RuleExpectations = Readonly<Record<string, ReadonlyArray<Pair>>>

/** Raw notice entries by path, checked before any can claim a message. */
export type Notices = Readonly<Record<string, ReadonlyArray<unknown>>>

interface Expectations {
  readonly rules: RuleExpectations
  readonly notices: Notices
}

type Notice = readonly [line: number, text: string]
const errorSeverity = 2
const noticeTupleSize = 2

/** Required rule reports missing from their fixtures. */
export const missingIn = (linted: Linted, rules: RuleExpectations) =>
  Arr.flatMap(Rec.toEntries(rules), missingPairsIn(linted))

/** Whether each expected pair claims exactly one full severity 2 message. */
export const matchesExactly = (
  messages: ReadonlyArray<Message>, pairs: ReadonlyArray<Pair>,
): boolean => {
  if (messages.length !== pairs.length) return false
  const unmatched = [...messages]
  for (const [rule, text] of pairs) {
    const index = unmatched.findIndex((found) =>
      found.severity === errorSeverity &&
      found.ruleId === rule && found.message === text)
    if (index === -1) return false
    unmatched.splice(index, 1)
  }
  return true
}

/** Paths listed more than once in the fixture classifications. */
export const repeatedClassifications = (listed: ReadonlyArray<string>) =>
  Arr.filter(Arr.dedupe(listed), (path) =>
    listed.indexOf(path) !== listed.lastIndexOf(path))

/** Invalid notice expectations and ruleless messages without one claim. */
export const noticeProblemsIn = (linted: Linted, expected: Expectations) => {
  const paths = Arr.appendAll(Rec.keys(expected.notices), Rec.keys(linted))
  return Arr.flatMap(Arr.dedupe(paths), noticeProblemsFor(linted, expected))
}

/** Fatal ESLint messages in any fixture. */
export const parseErrorsIn = (linted: Linted) =>
  Arr.flatMap(Rec.toEntries(linted), fatalMessagesIn)

const missingPairsIn = (linted: Linted) =>
  ([file, pairs]: readonly [string, ReadonlyArray<Pair>]) => {
    const messages = linted[file]?.messages ?? []
    const missingPair = (pair: Pair) => missingPairIn(file, messages, pair)
    return Arr.flatMap(pairs, missingPair)
  }

const missingPairIn = (
  file: string, messages: ReadonlyArray<Message>, pair: Pair,
) => Arr.some(messages, matchesRule(pair))
  ? []
  : [`${file}: ${pair[0]} "${pair[1]}"`]

const matchesRule = ([rule, text]: Pair) => (found: Message) =>
  found.severity === errorSeverity &&
  found.ruleId === rule &&
  found.message.includes(text)

/** Check both directions so each expectation and message has one match. */
const noticeProblemsFor = (linted: Linted, expected: Expectations) =>
  (file: string): ReadonlyArray<string> => {
    const messages = Arr.filter(linted[file]?.messages ?? [], isNotice)
    const raw = expected.notices[file] ?? []
    const allowed = Rec.has(expected.rules, file)
    const [valid, malformed] = Arr.partition(raw, decodeNotice)
    const notices = allowed ? valid : []
    const fileProblems = allowed ? [] : mustFailProblem(file, expected.notices)
    const malformedEntry = () => `${file}: malformed notice expectation`

    return [
      ...fileProblems,
      ...Arr.map(malformed, malformedEntry),
      ...Arr.flatMap(notices, noticeMatchProblems(file, messages)),
      ...Arr.flatMap(messages, noticeClaimProblems(file, notices)),
    ]
  }

const mustFailProblem = (file: string, notices: Notices) =>
  Rec.has(notices, file) ? [`${file}: notices require a must-fail fixture`] : []

const isNoticeExpectation = (value: unknown): value is Notice =>
  Arr.isArray(value) && isNoticeTuple(value)

const isNoticeTuple = (value: ReadonlyArray<unknown>) => {
  const [line, text] = value
  return Arr.length(value) === noticeTupleSize &&
    typeof line === "number" && Number.isInteger(line) && line >= 1 &&
    typeof text === "string" && text.length > 0
}

const decodeNotice = Filter.fromPredicate(isNoticeExpectation)

const isNotice = (found: Message) =>
  isFatal(found) ? false : found.ruleId === null

const isFatal = (found: Message) => found.fatal === true

const matchesNotice = ([line, text]: Notice) => (found: Message) =>
  found.line === line && found.message === text

const noticeMatchProblems = (
  file: string, messages: ReadonlyArray<Message>,
) => (notice: Notice) => {
  const [line, text] = notice
  const matches = Arr.length(Arr.filter(messages, matchesNotice(notice)))
  const location = `${file}:${String(line)}`
  return matches === 1
    ? []
    : [`${location}: expected one notice, found ${String(matches)}: ${text}`]
}

const noticeClaimProblems = (file: string, notices: ReadonlyArray<Notice>) =>
  (found: Message) => {
    const claimsMessage = (notice: Notice) => matchesNotice(notice)(found)
    const claims = Arr.length(Arr.filter(notices, claimsMessage))
    const location = `${file}:${String(found.line)}`
    if (claims === 0) {
      return [`${location}: unexpected ruleless message: ${found.message}`]
    }
    const count = String(claims)
    return claims === 1
      ? []
      : [`${location}: notice claimed ${count} times: ${found.message}`]
  }

const fatalMessagesIn = ([file, result]: readonly [string, Linted[string]]) => {
  const describeFatal = (found: Message) =>
    `${file}:${String(found.line)}: ${found.message}`
  return Arr.map(Arr.filter(result.messages, isFatal), describeFatal)
}
