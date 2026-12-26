import { Array as Arr, HashMap, HashSet, Number as Num, Option, Record as Rec,
  String as Str } from "effect"
import { constant } from "effect/Function"
import { matchedPlay, readGames, readRows, type GameRecords,
  type Row } from "./input.ts"
import { checkGame } from "./game.ts"
import type { GameResult } from "./result.ts"
import type { Replay } from "./replay.ts"
import { creditExampleLimit } from "./credit-check.ts"
import { reportJson } from "./report-json.ts"
import { sortedTally, tallySum } from "./tally.ts"

interface RowCursor {
  readonly remaining: HashSet.HashSet<string>
  readonly index: number
}

interface GameRows {
  readonly game: GameRecords
  readonly rows: ReadonlyArray<Row>
}

/** Checker results and the latest available replay for each identifier. */
export interface CheckedFile {
  /** Results in original game order. */
  readonly results: ReadonlyArray<GameResult>
  /** Last replay returned for each identifier, including problem games. */
  readonly replays: HashMap.HashMap<string, Replay>
}

type CreditEntry = [string, ReadonlyArray<string>]

const zero = Num.ReducerSum.initialValue
const percent = 100
const percentagePlaces = 2
const exampleLimit = 5
const firstEventId = "1"
const startingCounts = {
  "read:runnerCount:before": zero,
  "read:runnerCount:after": zero,
  "read:runnerCount:both": zero,
  "read:runnerCount:neither": zero,
  creditsAgree: zero,
  creditsDiffer: zero,
  creditsNotRead: zero,
  putouts: zero,
  assists: zero,
  errors: zero,
}
const introduction = [
  "# Chadwick differential check",
  Str.ReducerConcat.combineAll([
    "Runner destinations come from Chadwick. Section 7.7 defaults are ",
    "checked for third-out stays and where the step refuses a stated ",
    "outcome.",
  ]),
  Str.ReducerConcat.combineAll([
    "A runner Chadwick leaves on his base beside a runner forced onto it ",
    "by a third-out play is left unstated, counted as forcedRunnerLeft: ",
    "the step keeps an unstated runner on his base when the play ends ",
    "the half (design section 7.7, T08a5).",
  ]),
  Str.ReducerConcat.combineAll([
    "Out locations and the order of outs come from event text where ",
    "it gives them. Missing or conflicting readings use named inferences.",
  ]),
  Str.ReducerConcat.combineAll([
    "agreesWithInferredOrder takes part of its score from Chadwick. ",
    "Fielding credits read from the event text are compared with ",
    "Chadwick's putouts, assists and errors.",
  ]),
]
const notice = Str.ReducerConcat.combineAll([
  "The information used here was obtained free of charge from and is ",
  "copyrighted by Retrosheet. Interested parties may contact ",
  "Retrosheet at 20 Sunset Rd., Newark, DE 19711.",
])

/** Checks every game of an event file against its associated CSV. */
export const checkFile = (events: string, csv: string, year: number) => {
  const check = ({ game, rows }: GameRows) => checkGame(game, rows, year).result
  return Arr.map(rowsForGames(readGames(events), readRows(csv)), check)
}

/** Checks an event file and retains the replays needed for its export. */
export const checkFileWithReplays = (
  events: string, csv: string, year: number,
): CheckedFile => {
  const games = rowsForGames(readGames(events), readRows(csv))
  const check = (
    replays: CheckedFile["replays"], { game, rows }: GameRows,
  ): readonly [CheckedFile["replays"], GameResult] => {
    const { result, replay } = checkGame(game, rows, year)
    const retain = (played: Replay) => HashMap.set(replays, game.id, played)
    const next = Option.getOrElse(Option.map(replay, retain), constant(replays))
    return [next, result]
  }
  const [replays, results] = Arr.mapAccum(games,
    HashMap.empty<string, Replay>(), check)
  return { replays, results }
}

/** Partition rows in file order, retaining mismatches in their game. */
export const rowsForGames = (
  games: ReadonlyArray<GameRecords>, rows: ReadonlyArray<Row>,
) => {
  const gameId = ({ id }: GameRecords) => id
  const remaining = HashSet.fromIterable(Arr.map(games, gameId))
  const cursor = { remaining, index: zero }
  const [, slices] = Arr.mapAccum(games, cursor, takeRows(rows))
  return slices
}

/** Produces the report for the files read, with five examples at most. */
export const report = (
  results: ReadonlyArray<GameResult>, seasons: string, version: string,
) => Str.ReducerConcat.combineAll([
  Arr.join([
    ...introduction,
    `Chadwick ${version}. Seasons ${seasons}. Files downloaded 2026-12-16.`,
    notice,
    `Games read: ${String(Arr.length(results))}`,
    ...resultSections(results),
    "## Readings, skips, refusals and inferences",
    ...countLines(results),
    `Rows left unexamined: ${String(unexaminedRows(results))}`,
    "## Fielding credit examples",
    ...creditEvidence(results),
    "## All games",
    ...Arr.map(results, gameLine),
    "## Plays using readings and inferences (EVENT_ID/file line)",
    ...Arr.map(Arr.filter(results, hasUses), usesLine),
  ], "\n\n"),
  "\n",
])

/** A row of a later game may still belong to the current game's slice. */
const takeRows = (rows: ReadonlyArray<Row>) => (
  { remaining, index }: RowCursor, game: GameRecords,
): readonly [RowCursor, GameRows] => {
  const later = HashSet.remove(remaining, game.id)
  const expected = Arr.length(Arr.filter(game.records, matchedPlay))
  const nextRow = (position: number) => {
    const keep = (row: Row) =>
      staysInSlice(rows, row, position, later, game.id, index + expected)
    const advance = (row: Row): readonly [Row, number] => [row, position + 1]
    return Option.map(Option.filter(Arr.get(rows, position), keep), advance)
  }
  const slice = Arr.unfold(index, nextRow)
  const cursor = { remaining: later, index: index + Arr.length(slice) }
  return [cursor, { game, rows: slice }]
}

const staysInSlice = (
  rows: ReadonlyArray<Row>, row: Row, position: number,
  later: HashSet.HashSet<string>, currentId: string, expectedEnd: number,
): boolean => {
  const id = row.GAME_ID ?? Str.empty
  if (!HashSet.has(later, id)) return true
  if (position >= expectedEnd) return false
  const follows = (next: Row) => next.GAME_ID === currentId ||
    (next.GAME_ID === id && next.EVENT_ID === firstEventId)
  return Option.exists(Arr.get(rows, position + 1), follows)
}

const resultKind = ({ kind }: GameResult) => kind
const resultSections = (results: ReadonlyArray<GameResult>) => {
  const groups = Arr.groupBy(results, resultKind)
  const section = (kind: string) => {
    const games = Rec.get(groups, kind)
    return Option.map(games, renderResultGroup(kind, Arr.length(results)))
  }
  const kinds = Arr.dedupe(Arr.map(results, resultKind))
  return Arr.getSomes(Arr.map(kinds, section))
}

const renderResultGroup = (kind: string, total: number) => (
  games: ReadonlyArray<GameResult>,
): string => {
  const size = Arr.length(games)
  const share = (size / total * percent).toFixed(percentagePlaces)
  return Arr.join([`## ${kind} (${String(size)}, ${share}%)`,
    ...Arr.map(Arr.take(games, exampleLimit), example),
  ], "\n\n")
}

const countsOf = ({ counts }: GameResult) => counts
const countLine = ([name, amount]: [string, number]) =>
  `- ${name}: ${String(amount)}`
const countLines = (results: ReadonlyArray<GameResult>) => {
  const counts = Arr.reduce(Arr.map(results, countsOf), startingCounts,
    tallySum.combine)
  return Arr.map(sortedTally(counts), countLine)
}

const example = (result: GameResult): string => Arr.join([
  Str.ReducerConcat.combineAll([
    `- ${result.game}, EVENT_ID ${String(result.eventId)}, `,
    `line ${String(result.lineNumber)}, ${result.text}`,
  ]),
  `  - Chadwick ${reportJson(result.stated ?? null)}`,
  `  - Replay ${reportJson(result.derived ?? null)}`,
], "\n")

const unexamined = ({ unexamined }: GameResult) => unexamined
const unexaminedRows = (results: ReadonlyArray<GameResult>) =>
  Num.ReducerSum.combineAll(Arr.map(results, unexamined))

const gameLine = ({ game, kind, eventId, lineNumber }: GameResult) =>
  `- ${game}: ${kind} (event ${String(eventId)}, line ${String(lineNumber)})`
const hasUses = ({ uses }: GameResult) => Arr.isReadonlyArrayNonEmpty(uses)
const usesLine = ({ game, uses }: GameResult) =>
  `- ${game}: ${Arr.join(uses, " | ")}`

const creditEntries = ({ creditExamples }: GameResult): Array<CreditEntry> =>
  Rec.toEntries(creditExamples)
const creditKind = ([kind]: CreditEntry) => kind
const creditRows = ([, rows]: CreditEntry) => rows
const creditLine = (row: string) => `- ${row}`

const creditEvidence = (results: ReadonlyArray<GameResult>) => {
  const entries = Arr.flatMap(results, creditEntries)
  const groups = Arr.groupBy(entries, creditKind)
  const section = (kind: string) =>
    Option.map(Rec.get(groups, kind), renderCreditGroup(kind))
  const kinds = Arr.dedupe(Arr.map(entries, creditKind))
  return Arr.getSomes(Arr.map(kinds, section))
}

const renderCreditGroup = (kind: string) => (
  entries: ReadonlyArray<CreditEntry>,
): string => {
  const rows = Arr.take(Arr.flatMap(entries, creditRows), creditExampleLimit)
  return Arr.join([`### ${kind}`, ...Arr.map(rows, creditLine)], "\n\n")
}
