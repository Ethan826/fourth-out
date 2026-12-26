import { Array as Arr, HashMap, Option, Predicate, Result, Schema,
  String as Str } from "effect"
import { identity } from "effect/Function"
import type { FileChecks } from "./export-file.ts"
import type { ExportCheck, Occurrence } from "./export-types.ts"
import { emptyTally, increment, sortedTally, tallySum, type Tally } from
  "./tally.ts"

type Groups<A> = HashMap.HashMap<string, ReadonlyArray<A>>
type GameExample = Pick<ExportCheck, "game" | "detail">

/** Incremental report totals and bounded evidence for one inventory. */
export interface ExportReport {
  /** Game totals by result. */
  readonly results: Tally
  /** Occurrence totals by compared field. */
  readonly occurrences: Tally
  /** Counts of differences allowed by each named rule. */
  readonly rules: Tally
  /** Counts of differences with no applicable rule. */
  readonly unnamed: Tally
  /** Counts of omitted events by reason and kind. */
  readonly leftOut: Tally
  /** The first five examples of each result. */
  readonly examples: Groups<GameExample>
  /** The first three unnamed differences in each field. */
  readonly differences: Groups<Occurrence>
  /** Fields with unnamed differences, in first appearance order. */
  readonly differenceOrder: ReadonlyArray<string>
  /** One rendered line per game in inventory order. */
  readonly inventory: ReadonlyArray<string>
  /** Rendered file failures in inventory order, empty for successful files. */
  readonly failures: ReadonlyArray<string>
}

const exampleLimit = 5
const occurrenceLimit = 3
const percent = 100
const percentagePlaces = 2
const encodeJson = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown))

/** An export report before any files are checked. */
export const emptyExportReport: ExportReport = {
  results: emptyTally, occurrences: emptyTally, rules: emptyTally,
  unnamed: emptyTally, leftOut: emptyTally, examples: HashMap.empty(),
  differences: HashMap.empty(), differenceOrder: Arr.empty(),
  inventory: Arr.empty(), failures: Arr.empty(),
}

/** Add one file's results without modifying the previous report. */
export const addExportFile = (
  report: ExportReport, file: FileChecks,
): ExportReport => {
  const failures = Predicate.isUndefined(file.failure) ? report.failures :
    Arr.append(report.failures, reportJson(file.failure))
  const updated = Arr.reduce(file.games, report, addGame)
  return { ...updated, failures,
    inventory: Arr.appendAll(report.inventory, Arr.map(file.games, gameLine)),
  }
}

/** Render the results, bounded examples and full inventory of a report. */
export const renderExportReport = (
  report: ExportReport, title: string,
): string => Arr.join([
    `## ${title}`, `Games read: ${String(Arr.length(report.inventory))}`,
    ...resultSections(report),
    "### Occurrences by field (including named differences)",
    ...tallyLines(report.occurrences),
    "### Named differences", ...tallyLines(report.rules),
    "### Omitted events", ...tallyLines(report.leftOut),
    "### Unnamed differences (three examples per kind)",
    ...tallyLines(report.unnamed),
    ...differenceSections(report),
    "### File failures", ...report.failures,
    "### All games", ...report.inventory,
], "\n\n")

/** Encode evidence, spelling out missing values and encoding failures. */
export const reportJson = (detail: unknown): string =>
  Predicate.isUndefined(detail) ? "undefined" :
    Result.match(encodeJson(detail), {
      onSuccess: identity, onFailure: jsonFailure,
    })

/** Report the real and synthetic checks with the required source notice. */
export const exportReport = (
  real: ExportReport, synthetic: ExportReport, seasons: string, version: string,
  elapsedSeconds: number,
) => Str.ReducerConcat.combineAll([
  Arr.join([
    "# Chadwick export round trip",
    Str.ReducerConcat.combineAll([
      "Every exported non-NP play is checked against replay and, for real ",
      "games, the original Chadwick row. Fielding credits, EVENT_TX and ",
      "PITCH_SEQ_TX are excluded. Games refused by the original checker ",
      "are counted by its result.",
    ]),
    `Chadwick ${version}. Seasons ${seasons}.`,
    Str.ReducerConcat.combineAll([
      "The information used here was obtained free of charge from and is ",
      "copyrighted by Retrosheet. Interested parties may contact ",
      "Retrosheet at www.retrosheet.org.",
    ]),
    `Elapsed seconds: ${String(elapsedSeconds)}`,
    renderExportReport(real, "Real games"),
    renderExportReport(synthetic, "Synthetic games"),
  ], "\n\n"),
  "\n",
])

const gameLine = ({ game, kind }: ExportCheck) => `- ${game}: ${kind}`

const addGame = (report: ExportReport, check: ExportCheck): ExportReport => {
  const { game, kind, detail, leftOut, occurrences } = check
  const withResult: ExportReport = {
    ...report,
    results: increment(report.results, kind),
    leftOut: tallySum.combine(report.leftOut, leftOut),
    examples: retain(report.examples, kind, { game, detail }, exampleLimit),
  }
  return Arr.reduce(occurrences, withResult, addOccurrence)
}

const addOccurrence = (
  report: ExportReport, occurrence: Occurrence,
): ExportReport => {
  const { kind, allowed } = occurrence
  const occurrences = increment(report.occurrences, kind)
  const counted = { ...report, occurrences }
  return Predicate.isUndefined(allowed) ? addDifference(counted, occurrence) :
    { ...counted, rules: increment(counted.rules, allowed) }
}

const addDifference = (
  report: ExportReport, occurrence: Occurrence,
): ExportReport => {
  const { kind } = occurrence
  const differenceOrder = HashMap.has(report.differences, kind) ?
    report.differenceOrder : Arr.append(report.differenceOrder, kind)
  return { ...report, differenceOrder,
    unnamed: increment(report.unnamed, kind),
    differences: retain(report.differences, kind, occurrence, occurrenceLimit),
  }
}

const retain = <A>(
  groups: Groups<A>, kind: string, item: A, limit: number,
): Groups<A> => {
  const examples = examplesOf(groups, kind)
  return Arr.length(examples) < limit ?
    HashMap.set(groups, kind, Arr.append(examples, item)) : groups
}

const examplesOf = <A>(groups: Groups<A>, kind: string): ReadonlyArray<A> =>
  Option.getOrElse(HashMap.get(groups, kind), Arr.empty<A>)

const tallyLine = ([kind, amount]: [string, number]) =>
  `- ${kind}: ${String(amount)}`
const tallyLines = (counts: Tally) => Arr.map(sortedTally(counts), tallyLine)

const resultSections = (report: ExportReport): Array<string> => {
  const section = ([kind, amount]: [string, number]) => {
    const fraction = amount / Arr.length(report.inventory)
    const share = (fraction * percent).toFixed(percentagePlaces)
    return Arr.join([
      `### ${kind} (${String(amount)}, ${share}%)`,
      ...Arr.map(examplesOf(report.examples, kind), gameExample),
    ], "\n\n")
  }
  return Arr.map(sortedTally(report.results), section)
}

const gameExample = ({ game, detail }: GameExample) =>
  Arr.join([`- ${game}`, renderEvidence(detail)], "\n\n")

const differenceSections = (report: ExportReport): Array<string> => {
  const section = (kind: string) =>
    Arr.join([`#### ${kind}`,
      ...Arr.map(examplesOf(report.differences, kind), renderEvidence),
    ], "\n\n")
  return Arr.map(report.differenceOrder, section)
}

const renderEvidence = (detail: unknown) => `    ${reportJson(detail)}`
const jsonFailure = (error: Schema.SchemaError) =>
  `not written as JSON: ${String(error)}`
