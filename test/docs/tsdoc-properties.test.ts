// The property checks cover exported object types and schema fields.
// Fixtures exercise missing and misplaced comments, scan exclusions, and
// exact counts. The repository scan enforces the property minimum.
import { describe, expect, it } from "@effect/vitest"
import ts from "typescript"
import {
  checkFile, checkSources, sourcesUnder,
} from "../support/tsdoc-gate.ts"

// Vitest runs from the repository root. No @types/node is installed.
declare const process: { cwd: () => string }

/** The messages the gate reports for one in-memory source. */
const messagesFor = (text: string): ReadonlyArray<string> =>
  checkFile(
    ts.createSourceFile("case.ts", text, ts.ScriptTarget.Latest, true),
    "case.ts",
  ).findings.map((finding) => finding.message)

/**
 * The covered properties through T07b, including handoff refusals.
 * T09a adds 21 covered properties for export records and writer refusals.
 * T09c adds 29 covered properties for the export domain types, the header,
 * the two refusals and the projection modules.
 * T06g adds 21: the three event fields of the mark, the umpire's count, the
 * pitch mark, the list entry, the replay's list, `DivergenceNotNeeded`, the
 * marked step and the substitution facts. Its correction adds 2: the
 * raw line's play and pitch, each with a divergence always none.
 * T09h adds ten for the divergence record schemas and the held pitch note.
 * S01 adds twenty-five properties for the scorecard.
 * S02 adds fifteen properties for situations, outcomes, rows and refusals.
 * S03a adds twenty-three properties for click inputs, results and fielding.
 * S03b adds five properties for short-count fixes and pitch-plus-play acts.
 * S03c adds seven properties for choices and the button menu.
 * S04a adds six properties for pitch acts and the continued count.
 * S04b adds six properties for on-pitch choices and runner-button timings.
 * S04c adds five properties for moved events and unfinished replacements.
 * S04d adds fifteen properties for recorded results, offers and refusals.
 * U02 removes the writer field from NothingToUndo.
 * R01 adds the storage, lock, and identifier service properties.
 * Removing the process-local lock registry removes two folder identity fields.
 */
const propertyMinimum = 624

it("documents the checker properties", () => {
  const result = checkSources(sourcesUnder("tools/chadwick"), 0, 123)
  expect(result.findings).toEqual([])
  expect(result.properties).toBeGreaterThanOrEqual(123)
})

const propertyShapes: ReadonlyArray<readonly [string, string, string]> = [
  ["interface", "export interface Case { FIELD }", "value: number"],
  ["alias", "export type Case = { FIELD }", "value: number"],
  ["union", "export type Case = null | { FIELD }", "value: number"],
  [
    "nested", "export type Case = {\n/** Inner record. */\nouter: { FIELD } }",
    "value: number",
  ],
  ["error", "export class Case extends E()<{ FIELD }> {}", "value: number"],
  ["export list", "type Case = { FIELD }\nexport { Case }", "value: number"],
  ["struct", "const Case = Schema.Struct({ FIELD })", "value: Number"],
  ["tagged", "const Case = Schema.TaggedStruct('K', { FIELD })", "value: N"],
  [
    "class", "export class Case extends Schema.Class<Case>('C')({ FIELD }) {}",
    "value",
  ],
  [
    "tagged class",
    "class Case extends Schema.TaggedClass<Case>()('C', { FIELD }) {}",
    "value",
  ],
  ["nested struct", "const Case = wrap(Schema.Struct({ FIELD }))", "value"],
  ["shorthand", "const Case = () => Schema.Struct({ FIELD })", "value"],
  [
    "field record", "export const Case = { FIELD }\nSchema.Struct(Case)",
    "value",
  ],
]

const propertyCases = propertyShapes.map(([shape, template, field]) => ({
  shape, template, field,
}))

describe("the property gate", () => {
  it.each(propertyCases)("checks a field in $shape", (testCase) => {
    const { shape, template, field } = testCase
    const source = `/** A case. */\n${template}`
    const property = shape === "nested" ? "outer.value" : "value"
    expect(messagesFor(source.replace("FIELD", field)))
      .toEqual([`Case.${property}: no TSDoc`])
    const documented = `\n  /** The number under test. */\n  ${field}\n`
    expect(messagesFor(source.replace("FIELD", documented))).toEqual([])
  })

  it.each(["/** */", "// note", "/** A value. */\n  // note"])(
    "rejects the comment %s",
    (comment) => {
      const source = `/** A case. */\nexport interface Case {
  ${comment}
  value: number
}`
      expect(messagesFor(source)).toEqual(["Case.value: no TSDoc"])
    },
  )

  it("requires the comment on the field itself", () => {
    const source = `/**
 * A case with a value. The value holds the number under test.
 */
export interface Case { value: number }`
    expect(messagesFor(source)).toEqual(["Case.value: no TSDoc"])
  })

  it("excludes tags, enum members, lookup entries and private types", () => {
    const source = `/** A case. */
export interface Case { _tag: "case" }
Schema.Struct({ _tag: Number })
Schema.Enum({ First: 1 })
/** A lookup. */
export const lookup = { first: 1 }
interface Private { value: number }
/** An operation. */
export const read = (input: { value: number }): { output: number } => input
/** Settings. */
export const settings: { level: number } = { level: 1 }`
    expect(checkSources([{ path: "case.ts", text: source }], 4, 0)).toEqual({
      findings: [], exported: 4, properties: 0,
    })
  })

  it("counts reused imported fields only in their defining source", () => {
    const sources = [
      { path: "fields.ts", text: `/** Shared fields. */
const shared = {
  /** The number under test. */
  value: Number,
}, privateFields = { value: Number }
export { shared }
Schema.Struct(privateFields)
/** A case. */
export type Case = {
  /** A setting. */
  setting: number
}
export { Case as AnotherCase }` },
      { path: "use.ts", text: `import { shared as fields } from "./fields.ts"
Schema.TaggedStruct("first", fields)
Schema.Struct({ ...fields })` },
    ]
    expect(checkSources(sources, 3, 2)).toEqual({
      findings: [], exported: 3, properties: 2,
    })
    expect(checkSources(sources, 3, 3).findings.map((each) => each.message))
      .toEqual(["scanned 2 properties, fewer than the minimum 3"])
  })

  it("checks a function property without checking its signature types", () => {
    const source = `/** A reader. */
export interface Reader {
  /** Reads one entry. */
  read: (input: { value: number }) => { output: number }
  /** The number of entries available. */
  size: number
}`
    expect(checkSources([{ path: "reader.ts", text: source }], 1, 2)).toEqual({
      findings: [], exported: 1, properties: 2,
    })
  })

  it("counts each property once across mixed declarations", () => {
    const source = `/** An interface. */
export interface Entry {
  /** The entry identifier. */
  id: string
}
/** Two alternatives. */
export type Choice = {
  /** The numeric choice. */
  count: number
} | {
  /** The text choice. */
  text: string
}
/** A nested record. */
export type Settings = {
  /** Display settings. */
  display: {
    /** The width in pixels. */
    width: number
  }
}
/** A rejected entry. */
export class Failure extends ErrorFactory()<{
  /** The rejected entry's identifier. */
  id: string
}> {}
const EntrySchema = Schema.Struct({
  /** The entry identifier. */
  id: Schema.String,
})
const size = Schema.Number
const make = () => Schema.Struct({
  /** The number of entries. */
  size,
})
/** Shared schema fields. */
export const shared = {
  /** The entry label. */
  label: Schema.String,
}
Schema.Struct(shared)
Schema.TaggedStruct("named", shared)`
    // Interface 1, union 2, nested 2, error 1, structs 2, shared record 1.
    expect(checkSources([{ path: "mixed.ts", text: source }], 5, 9)).toEqual({
      findings: [], exported: 5, properties: 9,
    })
  })

  it("documents the required number of properties under src/", () => {
    const sources = sourcesUnder(`${process.cwd()}/src`)
    const result = checkSources(sources, 0, propertyMinimum)
    expect(result.findings).toEqual([])
    expect(result.properties).toBeGreaterThanOrEqual(propertyMinimum)
  })
})
