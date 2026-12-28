import { Array as Arr, Number as Num, Option, Result, String } from "effect"
import { constant } from "effect/Function"

/** A named refusal at a one-based line in the likely-results file. */
export interface LikelyResultsRefusal {
  /** The failed check. Count mismatches point at the header's counts. */
  readonly _tag: "MissingNotice" | "WrongFormat" | "NewerVersion" |
    "UnreadableLine" | "CountMismatch" | "UnknownEntryCode" | "DuplicateEntry" |
    "DuplicateRow" | "DuplicateRowEntry" | "EmptyRow" | "MissingBroadRow" |
    "EntryDoesNotFit" | "MissingFinalLf"
  /** One-based line with the fault, including the last line for missing LF. */
  readonly lineNumber: number
}

/** Encoding refused because the one- and two-character codes are exhausted. */
export interface EntryCodeCapacityExceeded {
  /** The name of the encoding refusal. */
  readonly _tag: "EntryCodeCapacityExceeded"
  /** Number of distinct entries the table needs to encode. */
  readonly entries: number
}

/** The first line, using the wording in the backlog's Retrosheet notice. */
export const notice = String.ReducerConcat.combineAll([
  "# The information used here was obtained free of charge from and is ",
  "copyrighted by Retrosheet. Interested parties may contact Retrosheet at ",
  "20 Sunset Rd., Newark, DE 19711.",
])

const format = "likely-results"
const version = 1
const headerLine = 2
const shortSymbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
const longPrefixes = "0123456789_-"
const longSuffixes = `${shortSymbols}${longPrefixes}`
const shortCapacity = String.length(shortSymbols)
const suffixCount = String.length(longSuffixes)
const longWidth = 2
const codePattern = /[A-Za-z]|[0-9_-][A-Za-z0-9_-]/gu
const countPattern = /^(?:0|[1-9][0-9]*)$/u

/** A code's ordinal in the implicit dictionary, or none for other text. */
export const readCode = (text: string): Option.Option<number> =>
  Option.gen(function* () {
    const leading = yield* String.charAt(text, 0)
    if (String.length(text) === 1) {
      return yield* String.indexOf(shortSymbols, leading)
    }
    if (String.length(text) !== longWidth) return yield* Option.none()
    const prefix = yield* String.indexOf(longPrefixes, leading)
    const trailing = yield* String.charAt(text, 1)
    const suffix = yield* String.indexOf(longSuffixes, trailing)
    return shortCapacity + prefix * suffixCount + suffix
  })

/** Split a packed row of codes, preserving its exact token spelling. */
export const readCodes = (
  text: string,
): Option.Option<ReadonlyArray<string>> => {
  const matches = Arr.fromIterable(String.matchAll(text, codePattern))
  const codes = Arr.map(matches, ([code]) => code)
  const matchesText = (parts: ReadonlyArray<string>) =>
    String.ReducerConcat.combineAll(parts) === text
  return Option.liftPredicate(codes, matchesText)
}

/** The code for a valid zero-based dictionary position. */
export const entryCode = (index: number): string => {
  if (index < shortCapacity) return symbolAt(shortSymbols, index)
  const pair = index - shortCapacity
  const prefix = symbolAt(longPrefixes, Math.floor(pair / suffixCount))
  const suffix = symbolAt(longSuffixes, pair % suffixCount)
  return String.ReducerConcat.combine(prefix, suffix)
}

const symbolAt = (alphabet: string, index: number): string =>
  Option.getOrElse(String.charAt(alphabet, index), constant(String.empty))

/** Number of available one- and two-character codes. */
export const entryCapacity =
  shortCapacity + String.length(longPrefixes) * suffixCount

/** Build an exact, named decoder refusal. */
export const refuse = (
  _tag: LikelyResultsRefusal["_tag"], lineNumber: number,
) => Result.fail({ _tag, lineNumber })

/** Spell the version header and the two section counts. */
export const header = (entries: number, rows: number): string =>
  Arr.join([
    format, ...Arr.map([version, entries, rows], globalThis.String),
  ], " ")

/** Read the counts only after verifying the format and version. */
export const readHeader = (line: string) => {
  const [name, versionText = String.empty, entriesText = String.empty,
    rowsText = String.empty, ...extra] = String.split(line, " ")
  if (name !== format) return refuse("WrongFormat", headerLine)
  if (!countPattern.test(versionText)) {
    return refuse("UnreadableLine", headerLine)
  }
  if (Number(versionText) > version) return refuse("NewerVersion", headerLine)
  const entries = readCount(entriesText)
  const rows = readCount(rowsText)
  if (Number(versionText) !== version || !Arr.isReadonlyArrayEmpty(extra) ||
      Option.isNone(entries) || Option.isNone(rows)) {
    return refuse("UnreadableLine", headerLine)
  }
  return Result.succeed({ entries: entries.value, rows: rows.value })
}

const readCount = (text: string) => {
  if (!countPattern.test(text)) return Option.none()
  return Option.filter(Num.parse(text), Number.isSafeInteger)
}
