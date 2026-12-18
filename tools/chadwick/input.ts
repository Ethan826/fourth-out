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
  readonly records: Array<FileRecord>
}

/** Reads one CSV record, including doubled quotes and quoted commas. */
export const csvFields = (input: string): Array<string> => {
  const fields: Array<string> = []
  let field = ""
  let quoted = false
  for (let index = 0; index < input.length; index++) {
    const character = input[index]
    if (character === '"') {
      if (quoted && input[index + 1] === '"') {
        field += '"'
        index++
      } else quoted = !quoted
    } else if (character === "," && !quoted) {
      fields.push(field)
      field = ""
    } else {
      field += character ?? ""
    }
  }
  return quoted ? [] : [...fields, field]
}

/** Reads LF or CRLF records, preserving original line numbers. */
export const readGames = (input: string): Array<GameRecords> => {
  const games: Array<GameRecords> = []
  for (const [index, raw] of input.split(/\r?\n/u).entries()) {
    if (raw === "") continue
    const fields = csvFields(raw)
    const lineNumber = index + 1
    if (fields[0] === "id" || raw.startsWith("id,")) {
      games.push({ id: fields[1] ?? "", records: [] })
    }
    games.at(-1)?.records.push({ lineNumber, fields })
  }
  return games
}

/** Reads the header and all rows from cwevent's -n output. */
export const readRows = (input: string): Array<Row> => {
  const [header = "", ...lines] = input.split(/\r?\n/u)
  const columns = csvFields(header)
  return lines.filter((raw) => raw !== "").map((raw) => {
    const values = csvFields(raw)
    return Object.fromEntries(columns.map((key, index) =>
      [key, values[index] ?? ""]))
  })
}

/** A play record for which Chadwick emits a row. */
export const matchedPlay = ({ fields }: FileRecord): boolean =>
  fields[0] === "play" && fields[6] !== "NP"

/** Matches all non-NP plays by id and consecutive event number. */
export const rowsMatch = (
  game: GameRecords, rows: ReadonlyArray<Row>,
): boolean => matchingIndex(game, rows) === undefined

/** Zero-based first unmatched play or row, if the two streams disagree. */
export const matchingIndex = (
  game: GameRecords, rows: ReadonlyArray<Row>,
): number | undefined => {
  const plays = game.records.filter(matchedPlay)
  const difference = rows.findIndex((row, index) =>
    row.GAME_ID !== game.id || Number(row.EVENT_ID) !== index + 1)
  if (difference >= 0) return difference
  return plays.length === rows.length ? undefined :
    Math.min(plays.length, rows.length)
}
