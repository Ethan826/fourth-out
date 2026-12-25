import { Array as Arr, Iterable, Option, Result, String, pipe } from "effect"
import {
  decodeGameEntry, encodeGameEntry, type GameEntry,
} from "../../domain/game-ledger.ts"
import { HandoffProblem } from "../../domain/handoff-problem.ts"
import {
  EntryNotEncodable, HandoffEmpty, HandoffIncomplete, HandoffLineRefused,
  NewerFormatVersion, NotHandoffFile, type HandoffRefusal,
} from "./errors.ts"
import {
  canonicalJson, header, newerHeader, readCount, readJson,
  supportedVersion, trailer,
} from "./json.ts"

/** The line number of the first entry, after the header (section 11.3). */
const firstEntryLine = 2

/** The version 1 lines, followed by a final LF (design section 11.3). */
export const encodeLedger = (
  entries: Arr.NonEmptyReadonlyArray<GameEntry>,
): Result.Result<string, EntryNotEncodable> =>
  Result.map(Result.all(Iterable.map(entries, encodeLine)), writeFile)

/**
 * Reads an entire handoff, in header, count and entry order (section 11.3).
 * Accepts a leading BOM, mixed LF and CRLF, and an unterminated last line.
 */
export const decodeLedger = (
  text: string,
): Result.Result<Arr.NonEmptyReadonlyArray<GameEntry>, HandoffRefusal> =>
  Result.gen(function* () {
    const [first, ...rest] = fileLines(text)
    yield* checkHeader(first)
    const lines = yield* checkCount(rest)
    const entries = yield* Result.all(Iterable.map(lines, decodeLine))
    return yield* nonempty(entries)
  })

const encodeLine = (entry: GameEntry, index: number) =>
  Result.mapError(writeEntry(entry), toEncodeRefusal(index))

const writeEntry = (entry: GameEntry) =>
  Result.flatMap(encodeGameEntry(entry), canonicalJson)

const toEncodeRefusal =
  (index: number) => (error: { readonly message: string }) =>
    new EntryNotEncodable({ index, reason: error.message })

const writeFile = (lines: ReadonlyArray<string>): string =>
  `${Arr.join([header, ...lines, trailer(Arr.length(lines))], "\n")}\n`

/** Drop one terminal line ending and one leading BOM, preserving blanks. */
const fileLines = (text: string) =>
  pipe(
    text,
    String.replace(/^\uFEFF/u, String.empty),
    String.replace(/\r?\n$/u, String.empty),
    String.split(/\r?\n/u),
  )

const checkHeader = (line: string) => {
  if (line === header) return Result.succeed(undefined)
  return Result.fail(Option.match(Result.getSuccess(readJson(line)).pipe(
    Option.flatMap(newerHeader),
  ), { onNone: notHandoff, onSome: unsupported }))
}

const notHandoff = () => new NotHandoffFile()

const unsupported = ({ version }: { readonly version: number }) =>
  new NewerFormatVersion({ found: version, supported: supportedVersion })

/** A count is recognized only in its exact spelling. */
const statedCount = (line: string) => Option.gen(function* () {
  const value = yield* Result.getSuccess(readJson(line))
  const { entries } = yield* readCount(value)
  const exactlyWritten = (count: number) => line === trailer(count)
  return yield* Option.liftPredicate(entries, exactlyWritten)
})

const checkCount = (rest: ReadonlyArray<string>) => {
  const stated = Option.flatMap(Arr.last(rest), statedCount)
  const lines = Option.isSome(stated) ? Arr.dropRight(rest, 1) : rest
  const found = Arr.length(lines)
  if (Option.isNone(stated) || stated.value !== found) {
    return Result.fail(new HandoffIncomplete({ stated, found }))
  }
  return Result.succeed(lines)
}

const nonempty = <A>(items: ReadonlyArray<A>) =>
  Arr.isReadonlyArrayNonEmpty(items)
    ? Result.succeed(items)
    : Result.fail(new HandoffEmpty())

const decodeLine = (text: string, index: number) => Result.gen(function* () {
  const lineNumber = index + firstEntryLine
  if (String.includes(text, "\r")) return yield* brokenJson(lineNumber)
  const value = yield* Result.mapError(readJson(text), badSyntax(lineNumber))
  const entry = yield* Result.mapError(
    decodeGameEntry(value), invalid(lineNumber),
  )
  const spelling = Result.getSuccess(writeEntry(entry))
  if (!Option.contains(spelling, text)) return yield* noncanonical(lineNumber)
  return entry
})

const badSyntax = (lineNumber: number) => () => new HandoffLineRefused({
  lineNumber, problem: HandoffProblem.enums.BrokenJson, reason: Option.none(),
})

const brokenJson = (lineNumber: number) => Result.fail(badSyntax(lineNumber)())

const invalid =
  (lineNumber: number) => (error: { readonly message: string }) =>
    new HandoffLineRefused({
      lineNumber, problem: HandoffProblem.enums.InvalidEntry,
      reason: Option.some(error.message),
    })

const noncanonical = (lineNumber: number) =>
  Result.fail(new HandoffLineRefused({
    lineNumber, problem: HandoffProblem.enums.NoncanonicalEntry,
    reason: Option.none(),
  }))
