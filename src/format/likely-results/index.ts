import {
  Array as Arr, HashMap, HashSet, Iterable, Option, Order, Result, String,
} from "effect"
import type {
  LikelyEntry, LikelyResults, LikelyRow,
} from "../../domain/likely-results.ts"
import { entryText, readEntry } from "./entry.ts"
import {
  entryCapacity, entryCode, header, notice, readCode, readCodes, readHeader,
  refuse,
  type EntryCodeCapacityExceeded, type LikelyResultsRefusal,
} from "./lines.ts"
import { fitsSituation, readSituation, situationText } from "./situation.ts"

interface Line {
  readonly text: string
  readonly number: number
}

const headerLines = 2
const firstBodyLine = headerLines + 1

/** Encode rows in order with an implicit dictionary of sorted entry texts. */
export const encodeLikelyResults = (
  table: LikelyResults,
): Result.Result<string, EntryCodeCapacityExceeded> => {
  const distinct = Arr.dedupe(Arr.flatMap(table, rowTexts))
  const entryTexts = Arr.sort(distinct, Order.String)
  if (Arr.length(entryTexts) > entryCapacity) {
    return Result.fail({
      _tag: "EntryCodeCapacityExceeded", entries: Arr.length(entryTexts),
    })
  }
  const codes = HashMap.fromIterable(Arr.map(entryTexts, codePair))
  const rows = Arr.map(table, writeRow(codes))
  const counts = header(Arr.length(entryTexts), Arr.length(rows))
  const lines = [notice, counts, ...entryTexts, ...rows]
  return Result.succeed(`${Arr.join(lines, "\n")}\n`)
}

/** Decode and validate one complete version-one likely-results file. */
export const decodeLikelyResults = (
  text: string,
): Result.Result<LikelyResults, LikelyResultsRefusal> =>
  Result.gen(function* () {
    const [first, second = String.empty, ...body] = yield* splitFile(text)
    if (first !== notice) return yield* refuse("MissingNotice", 1)
    const counts = yield* readHeader(second)
    if (counts.entries + counts.rows !== Arr.length(body) ||
        counts.entries > entryCapacity) {
      return yield* refuse("CountMismatch", headerLines)
    }
    const numbered = Arr.map(body, numberedLine)
    const [entryLines, rowLines] = Arr.splitAt(numbered, counts.entries)
    const entries = yield* readDictionary(entryLines)
    const rows = yield* Result.all(Iterable.map(rowLines, readRow(entries)))
    yield* checkRows(rows, rowLines)
    return rows
  })

const splitFile = (text: string) => {
  const lines = String.split(text, "\n")
  if (!String.endsWith(text, "\n")) {
    return refuse("MissingFinalLf", Arr.length(lines))
  }
  return Result.succeed(Arr.dropRight(lines, 1))
}

const rowTexts = ({ entries }: LikelyRow) => Arr.map(entries, entryText)

const codePair = (text: string, index: number): readonly [string, string] =>
  [text, entryCode(index)]

const writeRow = (codes: HashMap.HashMap<string, string>) =>
  ({ situation, entries }: LikelyRow): string => {
    const code = (entry: LikelyEntry) => HashMap.get(codes, entryText(entry))
    const references = Arr.getSomes(Arr.map(entries, code))
    const packed = String.ReducerConcat.combineAll(references)
    return `${situationText(situation)} ${packed}`
  }

const numberedLine = (text: string, index: number): Line =>
  ({ text, number: index + firstBodyLine })

const readDictionary = (lines: ReadonlyArray<Line>) =>
  Result.gen(function* () {
    const entries = yield* Result.all(Iterable.map(lines, parseEntryLine))
    const duplicate = repeated(Arr.map(lines, ({ text }) => text), lines)
    if (Option.isSome(duplicate)) {
      return yield* refuse("DuplicateEntry", duplicate.value)
    }
    return entries
  })

const parseEntryLine = ({ text, number }: Line) =>
  Result.fromOption(readEntry(text), unreadable(number))

const unreadable = (lineNumber: number) => (): LikelyResultsRefusal =>
  ({ _tag: "UnreadableLine", lineNumber })

const readRow = (dictionary: ReadonlyArray<LikelyEntry>) =>
  ({ text, number }: Line): Result.Result<LikelyRow, LikelyResultsRefusal> =>
    Result.gen(function* () {
      const [key, packed = String.empty, ...extra] = String.split(text, " ")
      const invalidLine = unreadable(number)
      const parsed = readSituation(key)
      const situation = yield* Result.fromOption(parsed, invalidLine)
      if (Arr.isReadonlyArrayNonEmpty(extra)) {
        return yield* Result.fail(invalidLine())
      }
      const codes = yield* Result.fromOption(readCodes(packed), invalidLine)
      if (!Arr.isReadonlyArrayNonEmpty(codes)) {
        return yield* refuse("EmptyRow", number)
      }
      const lookup = resolveCode(dictionary, number)
      const entries = yield* Result.all(Arr.map(codes, lookup))
      if (Arr.length(Arr.dedupe(codes)) !== Arr.length(codes)) {
        return yield* refuse("DuplicateRowEntry", number)
      }
      if (!Arr.every(entries, (entry) => fitsSituation(entry, situation))) {
        return yield* refuse("EntryDoesNotFit", number)
      }
      return { situation, entries }
    })

const resolveCode = (entries: ReadonlyArray<LikelyEntry>, lineNumber: number) =>
  (text: string): Result.Result<LikelyEntry, LikelyResultsRefusal> =>
    Result.gen(function* () {
      const parsed = readCode(text)
      const ordinal = yield* Result.fromOption(parsed, unreadable(lineNumber))
      return yield* Result.fromOption(Arr.get(entries, ordinal),
        (): LikelyResultsRefusal => ({ _tag: "UnknownEntryCode", lineNumber }))
    })

const repeated = (keys: ReadonlyArray<string>, lines: ReadonlyArray<Line>) => {
  const [, duplicates] = Arr.mapAccum(keys, HashSet.empty<string>(), markRepeat)
  const index = Arr.findFirstIndex(duplicates, (duplicate) => duplicate)
  return Option.flatMap(index, lineNumberAt(lines))
}

const lineNumberAt = (lines: ReadonlyArray<Line>) => (index: number) =>
  Option.map(Arr.get(lines, index), ({ number }) => number)

const markRepeat = (seen: HashSet.HashSet<string>, key: string):
  readonly [HashSet.HashSet<string>, boolean] =>
  [HashSet.add(seen, key), HashSet.has(seen, key)]

const checkRows = (rows: LikelyResults, lines: ReadonlyArray<Line>) => {
  const keys = Arr.map(rows, ({ situation }) => situationText(situation))
  const duplicate = repeated(keys, lines)
  if (Option.isSome(duplicate)) return refuse("DuplicateRow", duplicate.value)
  const available = HashSet.fromIterable(keys)
  const missing = Arr.findFirstIndex(rows, lacksBroadRow(available))
  const number = Option.flatMap(missing, lineNumberAt(lines))
  return Option.isSome(number) ? refuse("MissingBroadRow", number.value) :
    Result.void
}

const lacksBroadRow = (available: HashSet.HashSet<string>) =>
  ({ situation }: LikelyRow) => {
    const broad = { ...situation, fielders: Arr.empty() }
    return !HashSet.has(available, situationText(broad))
  }
