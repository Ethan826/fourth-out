import { Array as Arr, Data, Option, Result, Schema, String } from "effect"
import { ExportHeader } from "../../src/domain/export.ts"
import { csvFields, readRows, type GameRecords, type Row } from "./input.ts"

/** CSV columns compared with the original, in ruling 6 order. */
export const originalColumns = [
  "INN_CT", "BAT_HOME_ID", "OUTS_CT", "AWAY_SCORE_CT", "HOME_SCORE_CT",
  "BASE1_RUN_ID", "BASE2_RUN_ID", "BASE3_RUN_ID", "BAT_ID", "PIT_ID",
  "POS2_FLD_ID", "COUNT_TX", "EVENT_CD", "BAT_DEST_ID", "RUN1_DEST_ID",
  "RUN2_DEST_ID", "RUN3_DEST_ID", "EVENT_OUTS_CT", "EVENT_RUNS_CT",
  "GAME_END_FL",
]

/** Decode the original header, including the exact date and number syntax. */
export const headerOf = ({ id, records }: GameRecords) => {
  const info = (key: string) => records.find(({ fields }) =>
    Option.contains(Arr.head(fields), "info") && fields[1] === key)?.fields[2]
  const date = info("date")
  const number = info("number")
  const parts = /^([0-9]{4})\/([0-9]{2})\/([0-9]{2})$/u.exec(date ?? String.empty)
  return Schema.decodeUnknownResult(ExportHeader)({
    id, date: { year: Number(parts?.[1]), month: Number(parts?.[2]),
      day: Number(parts?.[3]) },
    number: /^[012]$/u.test(number ?? String.empty) ? Number(number) : NaN,
  })
}

/** A CSV without the required columns or with a malformed record. */
export class InvalidExportCsv extends Data.TaggedError("InvalidExportCsv")<{
  /** One-based CSV line whose width or header is invalid. */
  readonly lineNumber: number
}> {}

/** Validate CSV shape before the existing reader can fill missing cells. */
export const validateCsv = (csv: string): Result.Result<void, InvalidExportCsv> => {
  const [first = String.empty, ...lines] = csv.split(/\r?\n/u)
  const columns = csvFields(first)
  const required = ["GAME_ID", "EVENT_ID", ...originalColumns]
  if (required.some((key) => !columns.includes(key)) ||
    new Set(columns).size !== Arr.length(columns)) {
    return Result.fail(new InvalidExportCsv({ lineNumber: 1 }))
  }
  const malformed = lines.findIndex((line) =>
    line !== String.empty &&
    Arr.length(csvFields(line)) !== Arr.length(columns))
  return malformed < 0 ? Result.void :
    Result.fail(new InvalidExportCsv({ lineNumber: malformed + 2 }))
}

/** Read only structurally valid CSVs with the required comparison columns. */
export const checkedRows = (csv: string): Result.Result<
  Array<Row>, InvalidExportCsv
> => Result.map(validateCsv(csv), () => readRows(csv))
