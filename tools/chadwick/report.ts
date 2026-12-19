import { Array as Arr, Number as Num, String as Str } from "effect"
import { matchedPlay, readGames, readRows, type GameRecords, type Row } from "./input.ts"
import { checkGame } from "./game.ts"
import type { GameResult } from "./result.ts"
import type { Counts } from "./problem.ts"
import type { Replay } from "./replay.ts"
import { creditExampleLimit } from "./credit-check.ts"

/** Checks every game of an event file against its associated CSV. */
export const checkFile = (
  events: string, csv: string, year: number,
  observe?: (game: string, replay: Replay) => void,
) => {
  const games = readGames(events)
  const rows = readRows(csv)
  return rowsForGames(games, rows).map(({ game, rows }) =>
    checkGame(game, rows, year, (replay) => observe?.(game.id, replay)))
}

/** Partition rows in file order, retaining mismatches in their game. */
export const rowsForGames = (
  games: ReadonlyArray<GameRecords>, rows: ReadonlyArray<Row>,
) => {
  const remaining = new Set(games.map((game) => game.id))
  let index = 0
  return games.map((game) => {
    remaining.delete(game.id)
    const start = index
    const expected = game.records.filter(matchedPlay).length
    while (index < rows.length) {
      const id = rows[index]?.GAME_ID ?? ""
      const followsCurrent = rows[index + 1]?.GAME_ID === game.id
      const beforeNewStart = rows[index + 1]?.GAME_ID === id &&
        rows[index + 1]?.EVENT_ID === "1"
      if (remaining.has(id) &&
        ((!followsCurrent && !beforeNewStart) || index - start >= expected)) {
        break
      }
      index++
    }
    return { game, rows: rows.slice(start, index) }
  })
}

const grouped = <A, K>(items: ReadonlyArray<A>, keyOf: (item: A) => K) => {
  const groups = new Map<K, Array<A>>()
  for (const item of items) {
    const key = keyOf(item)
    const existing = groups.get(key)
    if (existing === undefined) groups.set(key, [item])
    else existing.push(item)
  }
  return groups
}

const sumCounts = (results: ReadonlyArray<GameResult>) => {
  const counts: Counts = {
    "read:runnerCount:before": Num.ReducerSum.initialValue,
    "read:runnerCount:after": Num.ReducerSum.initialValue,
    "read:runnerCount:both": Num.ReducerSum.initialValue,
    "read:runnerCount:neither": Num.ReducerSum.initialValue,
    creditsAgree: Num.ReducerSum.initialValue,
    creditsDiffer: Num.ReducerSum.initialValue,
    creditsNotRead: Num.ReducerSum.initialValue,
    putouts: Num.ReducerSum.initialValue,
    assists: Num.ReducerSum.initialValue,
    errors: Num.ReducerSum.initialValue,
  }
  for (const result of results) {
    for (const [name, amount] of Object.entries(result.counts)) {
      counts[name] = (counts[name] ?? 0) + amount
    }
  }
  return counts
}

const example = (result: GameResult): string => [
  `- ${result.game}, EVENT_ID ${String(result.eventId)}, ` +
    `line ${String(result.lineNumber)}, ` +
    result.text,
  "  - Chadwick " + JSON.stringify(result.stated ?? null),
  "  - Replay " + JSON.stringify(result.derived ?? null),
].join("\n")

/** Produces the report for the files read, with five examples at most. */
export const report = (
  results: ReadonlyArray<GameResult>, seasons: string, version: string,
) => {
  const groups = grouped(results, (result) => result.kind)
  const sections = Array.from(groups, ([kind, games]) => {
    const share = (games.length / results.length * 100).toFixed(2)
    return [`## ${kind} (${String(games.length)}, ${share}%)`,
      ...games.slice(0, 5).map(example)].join("\n\n")
  })
  return [
    "# Chadwick differential check",
    "Runner destinations come from Chadwick. Section 7.7 defaults are " +
      "checked for third-out stays and where the step refuses a stated " +
      "outcome.",
    Str.ReducerConcat.combineAll([
      "A runner Chadwick leaves on his base beside a runner forced onto it ",
      "by a third-out play is left unstated, counted as forcedRunnerLeft: ",
      "the step keeps an unstated runner on his base when the play ends ",
      "the half (design section 7.7, T08a5).",
    ]),
    "Out locations and the order of outs come from event text where " +
      "it gives them. Missing or conflicting readings use named inferences.",
    Str.ReducerConcat.combineAll([
      "agreesWithInferredOrder takes part of its score from Chadwick. ",
      "Fielding credits read from the event text are compared with ",
      "Chadwick's putouts, assists and errors.",
    ]),
    `Chadwick ${version}. Seasons ${seasons}. Files downloaded 2026-12-16.`,
    "The information used here was obtained free of charge from and is " +
      "copyrighted by Retrosheet. Interested parties may contact " +
      "Retrosheet at 20 Sunset Rd., Newark, DE 19711.",
    `Games read: ${String(results.length)}`,
    ...sections,
    "## Readings, skips, refusals and inferences",
    ...Object.entries(sumCounts(results)).sort().map(([name, amount]) =>
      `- ${name}: ${String(amount)}`),
    `Rows left unexamined: ${String(results.reduce((total, result) =>
      total + result.unexamined, 0))}`,
    "## Fielding credit examples",
    ...creditEvidence(results),
    "## All games",
    ...results.map((result) =>
      `- ${result.game}: ${result.kind} (event ${String(result.eventId)}, ` +
      `line ${String(result.lineNumber)})`),
    "## Plays using readings and inferences (EVENT_ID/file line)",
    ...results.filter((result) => result.uses.length > 0).map((result) =>
      `- ${result.game}: ${result.uses.join(" | ")}`),
  ].join("\n\n") + "\n"
}

const creditEvidence = (results: ReadonlyArray<GameResult>) => {
  const examples = new Map<string, Array<string>>()
  for (const result of results) {
    for (const [kind, rows] of Object.entries(result.creditExamples)) {
      const existing = examples.get(kind) ?? Arr.empty()
      examples.set(kind, [...existing, ...rows].slice(0, creditExampleLimit))
    }
  }
  return Array.from(examples, ([kind, rows]) =>
    [`### ${kind}`, ...rows.map((row) =>
      Str.ReducerConcat.combineAll(["- ", row]))].join("\n\n"))
}
