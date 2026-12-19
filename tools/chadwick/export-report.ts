import { Array as Arr, Record as Rec } from "effect"
import type { FileChecks } from "./export-file.ts"
import type { ExportCheck, Occurrence } from "./export-types.ts"
import { addCounts, count, type Counts } from "./problem.ts"

const exampleLimit = 5
const occurrenceLimit = 3
const percent = 100

const retain = <A>(
  groups: Map<string, Array<A>>, kind: string, item: A, limit: number,
) => {
  const group = groups.get(kind)
  if (group === undefined) groups.set(kind, [item])
  else if (group.length < limit) group.push(item)
}

const tally = (counts: Counts) => Object.entries(counts).sort().map(
  ([kind, amount]) => "- " + kind + ": " + String(amount))

/** Incremental report totals and bounded evidence, for one inventory. */
export class ExportReport {
  private readonly results: Counts = Rec.empty()
  private readonly occurrences: Counts = Rec.empty()
  private readonly rules: Counts = Rec.empty()
  private readonly unnamed: Counts = Rec.empty()
  private readonly leftOut: Counts = Rec.empty()
  private readonly examples = new Map<string, Array<ExportCheck>>()
  private readonly differences = new Map<string, Array<Occurrence>>()
  private readonly inventory: Array<string> = Arr.empty()
  private readonly failures: Array<string> = Arr.empty()

  /** Record a file's results and every occurrence and omission. */
  add(file: FileChecks): void {
    if (file.failure !== undefined) {
      this.failures.push(JSON.stringify(file.failure))
    }
    for (const game of file.games) this.addGame(game)
  }

  private addGame(game: ExportCheck): void {
    count(this.results, game.kind)
    this.inventory.push("- " + game.game + ": " + game.kind)
    addCounts(this.leftOut, game.leftOut)
    retain(this.examples, game.kind, { ...game, occurrences: Arr.empty() },
      exampleLimit)
    for (const occurrence of game.occurrences) {
      count(this.occurrences, occurrence.kind)
      if (occurrence.allowed !== undefined) count(this.rules, occurrence.allowed)
      else {
        count(this.unnamed, occurrence.kind)
        retain(this.differences, occurrence.kind, occurrence, occurrenceLimit)
      }
    }
  }

  /** Render counts over the whole inventory and every game's result. */
  render(title: string): string {
    const sections = [
      "## " + title, "Games read: " + String(this.inventory.length),
      ...this.resultSections(),
      "### Occurrences by field (including named differences)",
      ...tally(this.occurrences),
      "### Named differences", ...tally(this.rules),
      "### Omitted events", ...tally(this.leftOut),
      "### Unnamed differences (three examples per kind)",
      ...tally(this.unnamed),
      ...Array.from(this.differences, ([kind, examples]) =>
        "#### " + kind + "\n\n" + examples.map(renderEvidence).join("\n\n")),
      "### File failures", ...this.failures,
      "### All games", ...this.inventory,
    ]
    return sections.join("\n\n")
  }

  private resultSections(): Array<string> {
    return Object.entries(this.results).sort().map(([kind, amount]) => {
      const share = (amount / this.inventory.length * percent).toFixed(2)
      const examples = this.examples.get(kind) ?? Arr.empty()
      return [
        "### " + kind + " (" + String(amount) + ", " + share + "%)",
        ...examples.map(({ game, detail }) => "- " + game + "\n\n" +
          renderEvidence(detail)),
      ].join("\n\n")
    })
  }
}

const renderEvidence = (detail: unknown) =>
  "    " + JSON.stringify(detail)

/** Report the real and synthetic checks with the required source notice. */
export const exportReport = (
  real: ExportReport, synthetic: ExportReport, seasons: string, version: string,
  elapsedSeconds: number,
) => [
  "# Chadwick export round trip",
  "Every exported non-NP play is checked against replay and, for real games, " +
    "the original Chadwick row. Fielding credits, EVENT_TX and PITCH_SEQ_TX " +
    "are excluded. Games refused by the original checker are counted by its result.",
  "Chadwick " + version + ". Seasons " + seasons + ".",
  "The information used here was obtained free of charge from and is " +
    "copyrighted by Retrosheet. Interested parties may contact " +
    "Retrosheet at www.retrosheet.org.",
  "Elapsed seconds: " + String(elapsedSeconds),
  real.render("Real games"), synthetic.render("Synthetic games"),
].join("\n\n") + "\n"
