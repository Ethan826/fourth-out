import { expect, it } from "@effect/vitest"
import { checkExport } from "../../tools/chadwick/export-check.ts"
import { ExportFileFailure } from "../../tools/chadwick/export-io.ts"
import { addExportFile, emptyExportReport, renderExportReport } from
  "../../tools/chadwick/export-report.ts"
import type { ExportCheck, Occurrence } from
  "../../tools/chadwick/export-types.ts"
import { report } from "../../tools/chadwick/report.ts"
import { gameResult } from "../../tools/chadwick/result.ts"
import { setupOneA } from "../support/worked/setup.ts"
import { preparedOf } from "./export-fixtures.ts"

const occurrence = (kind: string, sample: string): Occurrence => ({
  kind, allowed: undefined,
  comparison: { field: kind, stated: sample, derived: "0" },
  evidence: { game: sample, sources: [] },
})

const gameCheck = (
  game: string, kind: string, occurrences: ReadonlyArray<Occurrence>,
): ExportCheck => ({ game, kind, detail: { game }, occurrences, leftOut: {} })

it("keeps each check-report section's order and first five examples", () => {
  const first = gameResult("zeta-1", "zeta", { a: 1, "a+b": 1 }, 0,
    undefined, undefined, undefined, [], { zetaCredit: ["sample-one"] })
  const second = gameResult("alpha-1", "alpha", {}, 0,
    undefined, undefined, undefined, [], { alphaCredit: ["sample-two"] })
  const more = [2, 3, 4, 5, 6].map((index) =>
    gameResult(`zeta-${String(index)}`, "zeta", {}, 0))
  const rendered = report([first, second, ...more], "2023", "fixture")
  const headings = rendered.match(/^## (?:alpha|zeta) .*$/gmu)
  expect(headings).toEqual(["## zeta (6, 85.71%)", "## alpha (1, 14.29%)"])
  const zeta = rendered.split("## zeta (")[1]?.split("\n\n## ")[0]
  expect(zeta?.match(/^- zeta-\d/gmu)).toEqual([
    "- zeta-1", "- zeta-2", "- zeta-3", "- zeta-4", "- zeta-5",
  ])
  const countsHeader = "## Readings, skips, refusals and inferences"
  const counts = rendered.split(countsHeader)[1]
    ?.split("## Fielding credit examples")[0]
  expect(counts?.match(/^- a(?:\+b)?: 1$/gmu)).toEqual(["- a+b: 1", "- a: 1"])
  expect(rendered.match(/^### (?:alpha|zeta)Credit$/gmu))
    .toEqual(["### zetaCredit", "### alphaCredit"])
})

it("matches the full fcf6188 export report and preserves earlier reports", () => {
  const one = gameCheck("one", "a", [
    occurrence("zeta", "sample-one"), occurrence("alpha", "earliest"),
    occurrence("zeta", "sample-two"),
  ])
  const earlier = addExportFile(emptyExportReport, { games: [one] })
  expect(renderExportReport(earlier, "Fixture")).toBe(firstFile)
  const failure = new ExportFileFailure({
    kind: "unread", path: "missing", detail: "fixture",
  })
  const two = gameCheck("two", "a+b", [
    occurrence("zeta", "sample-three"), occurrence("zeta", "fourth"),
  ])
  const complete = addExportFile(earlier, { failure, games: [two] })
  expect(renderExportReport(complete, "Fixture")).toBe(bothFiles)
  expect(renderExportReport(earlier, "Fixture")).toBe(firstFile)
})

it("renders past a JSON refusal and prints undefined for setup-only games", () => {
  const setupOnly = checkExport(preparedOf([setupOneA]), [])
  expect(setupOnly.detail).toBeUndefined()
  const invalid = { ...gameCheck("invalid", "invalid", []), detail: 1n }
  const rendered = renderExportReport(addExportFile(emptyExportReport, {
    games: [invalid, setupOnly],
  }), "Fixture")
  expect(rendered).toContain("\n    undefined\n")
  expect(rendered).toContain([
    "    not written as JSON: SchemaError(Expected a JSON-serializable value)",
    "### Occurrences by field (including named differences)",
  ].join("\n\n"))
  expect(rendered).toContain("### All games\n\n- invalid: invalid")
})

const firstFile = `## Fixture

Games read: 1

### a (1, 100.00%)

- one

    {"game":"one"}

### Occurrences by field (including named differences)

- alpha: 1

- zeta: 2

### Named differences

### Omitted events

### Unnamed differences (three examples per kind)

- alpha: 1

- zeta: 2

#### zeta

    {"kind":"zeta",\
"comparison":{"field":"zeta","stated":"sample-one","derived":"0"},\
"evidence":{"game":"sample-one","sources":[]}}

    {"kind":"zeta",\
"comparison":{"field":"zeta","stated":"sample-two","derived":"0"},\
"evidence":{"game":"sample-two","sources":[]}}

#### alpha

    {"kind":"alpha",\
"comparison":{"field":"alpha","stated":"earliest","derived":"0"},\
"evidence":{"game":"earliest","sources":[]}}

### File failures

### All games

- one: a`

const bothFiles = `## Fixture

Games read: 2

### a+b (1, 50.00%)

- two

    {"game":"two"}

### a (1, 50.00%)

- one

    {"game":"one"}

### Occurrences by field (including named differences)

- alpha: 1

- zeta: 4

### Named differences

### Omitted events

### Unnamed differences (three examples per kind)

- alpha: 1

- zeta: 4

#### zeta

    {"kind":"zeta",\
"comparison":{"field":"zeta","stated":"sample-one","derived":"0"},\
"evidence":{"game":"sample-one","sources":[]}}

    {"kind":"zeta",\
"comparison":{"field":"zeta","stated":"sample-two","derived":"0"},\
"evidence":{"game":"sample-two","sources":[]}}

    {"kind":"zeta",\
"comparison":{"field":"zeta","stated":"sample-three","derived":"0"},\
"evidence":{"game":"sample-three","sources":[]}}

#### alpha

    {"kind":"alpha",\
"comparison":{"field":"alpha","stated":"earliest","derived":"0"},\
"evidence":{"game":"earliest","sources":[]}}

### File failures

{"kind":"unread","path":"missing","detail":"fixture",\
"_tag":"ExportFileFailure"}

### All games

- one: a

- two: a+b`
