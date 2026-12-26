import { Array as Arr, Option, Record as Rec, String as Str } from "effect"
import { constant } from "effect/Function"

/** One numbered event-file record, with CSV quoting removed. */
export interface FileRecord {
  /** One-based location in the event file. */
  readonly lineNumber: number
  /** Fields in the order the file writes them. */
  readonly fields: ReadonlyArray<string>
}

/** One cwevent row keyed by its column headers. */
export type Row = Readonly<Record<string, string>>

/** A group of records beginning with an id record. */
export interface GameRecords {
  /** Retrosheet's game identifier. */
  readonly id: string
  /** All records of this game, in file order. */
  readonly records: ReadonlyArray<FileRecord>
}

interface CsvState {
  readonly quoted: boolean
  readonly skipQuote: boolean
  readonly field: string
}

interface GroupedRecord {
  readonly start: number
  readonly record: FileRecord
}

const quote = '"'
const comma = ","
const quotes = /"/gu
const lineBreak = /\r?\n/u
/** Fields with no embedded commas, doubled quotes or partial quoting. */
const simpleRecord = /^(?:(?:"[^",]*"|[^",]*),)*(?:"[^",]*"|[^",]*)$/u
/** Zero-based event text column in a Retrosheet play record. */
const eventField = 6
const idRecord = "id"
const emptyCsv: CsvState = {
  quoted: false, skipQuote: false, field: Str.empty,
}

/** Reads one CSV record, including doubled quotes and quoted commas. */
export const csvFields = (input: string): Array<string> =>
  simpleRecord.test(input)
    ? Str.split(Str.replace(input, quotes, Str.empty), comma)
    : complexFields(input)

/** Reads LF or CRLF records, preserving original line numbers. */
export const readGames = (input: string): Array<GameRecords> => {
  const [, records] = Arr.mapAccum(Str.split(input, lineBreak),
    Option.none<number>(), groupRecord)
  const groupedRecords = Arr.getSomes(records)
  if (!Arr.isReadonlyArrayNonEmpty(groupedRecords)) return Arr.empty()
  const groups = Arr.groupWith(groupedRecords, sameStartLine)
  return Arr.map(groups, gameRecords)
}

/** Reads the header and all rows from cwevent's -n output. */
export const readRows = (input: string): Array<Row> => {
  const [header, ...lines] = Str.split(input, lineBreak)
  const columns = csvFields(header)
  return Arr.map(Arr.filter(lines, Str.isNonEmpty), readRow(columns))
}

/** A play record for which Chadwick emits a row. */
export const matchedPlay = ({ fields }: FileRecord): boolean =>
  Option.contains(Arr.head(fields), "play") &&
  !Option.contains(Arr.get(fields, eventField), "NP")

/** Matches all non-NP plays by id and consecutive event number. */
export const rowsMatch = (
  game: GameRecords, rows: ReadonlyArray<Row>,
): boolean => matchingIndex(game, rows) === undefined

/** Zero-based first unmatched play or row, if the two streams disagree. */
export const matchingIndex = (
  game: GameRecords, rows: ReadonlyArray<Row>,
): number | undefined => {
  const plays = Arr.length(Arr.filter(game.records, matchedPlay))
  const rowCount = Arr.length(rows)
  const different = (row: Row, index: number) =>
    row.GAME_ID !== game.id || Number(row.EVENT_ID) !== index + 1
  const difference = Arr.findFirstIndex(rows, different)
  return Option.getOrElse(difference, () => missingIndex(plays, rowCount))
}

/** Match the legacy quote rules on records outside the fast path. */
const complexFields = (input: string): Array<string> => {
  const characters = Arr.fromIterable(input)
  const step = csvStep(characters)
  const [state, fields] = Arr.mapAccum(characters, emptyCsv, step)
  return state.quoted ? Arr.empty() :
    Arr.append(Arr.getSomes(fields), state.field)
}

const csvStep = (characters: ReadonlyArray<string>) => (
  state: CsvState, character: string, index: number,
): readonly [CsvState, Option.Option<string>] => {
  if (state.skipQuote) return [{ ...state, skipQuote: false }, Option.none()]
  if (character === quote) {
    return [readQuote(state, characters, index), Option.none()]
  }
  if (!state.quoted && character === comma) {
    return [emptyCsv, Option.some(state.field)]
  }
  return [appendCharacter(state, character), Option.none()]
}

const readQuote = (
  state: CsvState, characters: ReadonlyArray<string>, index: number,
): CsvState => {
  const doubled = state.quoted &&
    Option.contains(Arr.get(characters, index + 1), quote)
  return doubled ? { ...appendCharacter(state, quote), skipQuote: true } :
    { ...state, quoted: !state.quoted }
}

const appendCharacter = (state: CsvState, character: string): CsvState => ({
  ...state, field: Str.ReducerConcat.combineAll([state.field, character]),
})

/** The raw id prefix still starts a game when quoting is malformed. */
const groupRecord = (
  start: Option.Option<number>, raw: string, index: number,
): readonly [Option.Option<number>, Option.Option<GroupedRecord>] => {
  if (Str.isEmpty(raw)) return [start, Option.none()]
  const fields = csvFields(raw)
  const lineNumber = index + 1
  const isId = Option.contains(Arr.head(fields), idRecord) ||
    Str.startsWith(raw, "id,")
  const group = isId ? Option.some(lineNumber) : start
  const assignGroup = (start: number) =>
    ({ start, record: { lineNumber, fields } })
  return [group, Option.map(group, assignGroup)]
}

const sameStartLine = (left: GroupedRecord, right: GroupedRecord) =>
  left.start === right.start
const fileRecord = ({ record }: GroupedRecord) => record

const gameRecords = (
  group: Arr.NonEmptyReadonlyArray<GroupedRecord>,
): GameRecords => ({
  id: Option.getOrElse(Arr.get(Arr.headNonEmpty(group).record.fields, 1),
    constant(Str.empty)),
  records: Arr.map(group, fileRecord),
})

const readRow = (columns: ReadonlyArray<string>) => (raw: string): Row => {
  const values = csvFields(raw)
  const entry = (key: string, index: number): [string, string] =>
    [key, values[index] ?? Str.empty]
  return Rec.fromEntries(Arr.map(columns, entry))
}

const missingIndex = (plays: number, rows: number): number | undefined =>
  plays === rows ? undefined : Math.min(plays, rows)
