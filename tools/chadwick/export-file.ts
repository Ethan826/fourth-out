import { Array as Arr, MutableHashMap, Number as Num, Option, Record as Rec,
  Result, String as Str } from "effect"
import { checkExport, omissionCounts, prepareOriginal, unpaired } from "./export-check.ts"
import { checkedRows, validateCsv } from "./export-input.ts"
import { ExportFileFailure, type ExportIO } from "./export-io.ts"
import type { ExportCheck, PreparedGame } from "./export-types.ts"
import { readGames, type GameRecords, type Row } from "./input.ts"
import type { Replay } from "./replay.ts"
import { checkFile, rowsForGames } from "./report.ts"

type Prepared = Result.Result<PreparedGame, ExportCheck>

/** File-level failure and the games assigned to it. */
export interface FileChecks {
  /** Every known game of this file, in original order. */
  readonly games: ReadonlyArray<ExportCheck>
  /** File failure, absent when the file ran successfully. */
  readonly failure?: ExportFileFailure
}

const failed = (
  ids: ReadonlyArray<string>, failure: ExportFileFailure,
  prepared: ReadonlyArray<Prepared> = Arr.empty(),
): FileChecks => ({
  failure,
  games: ids.map((id, index) => {
    const item = prepared[index]
    const omissions = item === undefined ? Rec.empty<string, number>() : Result.match(item, {
      onSuccess: (game) => omissionCounts(game.game, game.export),
      onFailure: (check) => check.leftOut,
    })
    return unpaired(id, failure.kind, failure, omissions)
  }),
})

/** Inventory and check an original file, independently of any other file. */
export const checkOriginalFile = (
  io: ExportIO, name: string, year: string,
  team: Result.Result<void, ExportFileFailure>,
): FileChecks => {
  const events = io.read(`data/retrosheet/${name}`, "originalFileNotRead")
  const csvPath = `data/cwevent/${name}.csv`
  const csv = io.read(csvPath, "originalCsvNotRead")
  if (Result.isFailure(events)) {
    const ids = Result.isSuccess(csv) ? idsFromCsv(csv.success) : Arr.empty()
    return failed(ids, events.failure)
  }
  const games = readGames(events.success)
  const ids = games.map(({ id }) => id)
  if (Result.isFailure(csv)) return failed(ids, csv.failure)
  const rows = validateCsv(csv.success)
  if (Result.isFailure(rows)) return failed(ids, new ExportFileFailure({
    kind: "originalCsvMalformed", path: csvPath,
    detail: `CSV line ${String(rows.failure.lineNumber)}`,
  }))
  if (Result.isFailure(team)) return failed(ids, new ExportFileFailure({
    kind: team.failure.kind, path: name,
    detail: `${team.failure.path} ${team.failure.detail}`,
  }))
  return checkReadFile(io, name, year, events.success, csv.success, ids, games)
}

/** Collect checker replays by ID before preparing the games in file order. */
const checkReadFile = (
  io: ExportIO, name: string, year: string, events: string, csv: string,
  ids: ReadonlyArray<string>, games: ReadonlyArray<GameRecords>,
): FileChecks => {
  const replays = MutableHashMap.empty<string, Replay>()
  const observe = (id: string, played: Replay) =>
    MutableHashMap.set(replays, id, played)
  const checked = checkFile(events, csv, Number(year), observe)
  const originalLines = events.split(/\r?\n/u)
  const prepare = (game: GameRecords, index: number) => {
    const result = checked[index]
    return result === undefined ? Result.fail(unpaired(game.id,
      "checkerResultMissing", game)) :
      prepareOriginal(game, result,
        Option.getOrUndefined(MutableHashMap.get(replays, game.id)),
        originalLines)
  }
  return checkPreparedFile(io, year, year, name, ids, Arr.map(games, prepare))
}

const idsFromCsv = (csv: string) => Result.match(checkedRows(csv), {
  onFailure: () => Arr.empty<string>(),
  onSuccess: (rows) => [...new Set(rows.map((row) => row.GAME_ID ?? Str.empty))],
})

/** Encode a file's prepared games in their original order and read its rows. */
export const checkPreparedFile = (
  io: ExportIO, folder: string, year: string, name: string,
  ids: ReadonlyArray<string>, prepared: ReadonlyArray<Prepared>,
): FileChecks => {
  const exported = Arr.getSuccesses(prepared)
  if (Arr.isReadonlyArrayEmpty(exported)) {
    return { games: Arr.getFailures(prepared) }
  }
  const written = io.write(`data/export/${folder}/${name}`,
    Str.ReducerConcat.combineAll(exported.map(({ text }) => text)))
  if (Result.isFailure(written)) return failed(ids, written.failure, prepared)
  const ran = io.run(folder, year, name)
  if (Result.isFailure(ran)) return failed(ids, ran.failure, prepared)
  const rows = checkedRows(ran.success)
  if (Result.isFailure(rows)) return failed(ids, new ExportFileFailure({
    kind: "exportCsvMalformed", path: `data/export-cwevent/${folder}/${name}`,
    detail: `CSV line ${String(rows.failure.lineNumber)}`,
  }), prepared)
  return { games: compareFile(prepared, rows.success) }
}

const compareFile = (
  prepared: ReadonlyArray<Prepared>, rows: ReadonlyArray<Row>,
) => {
  const games = Arr.getSuccesses(prepared).flatMap(({ text }) => readGames(text))
  const partitioned = rowsForGames(games, rows)
  const start = Num.ReducerSum.initialValue
  const positions = Arr.scan(prepared, { index: start, offset: start },
    (position, item) => Result.match(item, {
      onFailure: () => position,
      onSuccess: ({ text }) => ({
        index: position.index + 1,
        offset: position.offset + Arr.length(text.split("\n")) - 1,
      }),
    }))
  return Arr.zip(prepared, positions).map(([item, { index, offset }]) => Result.match(item, {
    onFailure: (check) => check,
    onSuccess: (game) => {
      const partition = partitioned[index]
      return checkExport(game, partition?.rows ?? Arr.empty(), offset)
    },
  }))
}
