// Drift test for the architecture diagram (skill decision-core-architecture,
// "Drawing a project's layers").
//
// docs/diagrams/onion.svg is drawn by the skill's vendored generator from
// docs/diagrams/onion-spec.json (`bun run diagram`). Facts:
//
// - the committed SVG is exactly what the generator draws from the spec;
// - the spec's import lists are exactly the lint layer table in
//   eslint.layers.json.
//
// Counterexamples it must fail: a hand-edited or stale SVG; a spec edited
// without regenerating; a layer edge added to the lint table and not to the
// drawing, or the reverse. Blind spot: it cannot judge whether a ring's note
// describes its layer well.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Option, Order as Ord, Record as Rec } from "effect"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import layers from "../../eslint.layers.json"
import spec from "../../docs/diagrams/onion-spec.json"

// vitest runs from the repository root; no @types/node is installed.
declare const process: { cwd: () => string }

const root = process.cwd()

/** One layer of the spec, as the generator reads it. */
interface SpecLayer {
  readonly dir: string
  readonly name: string
  readonly imports: ReadonlyArray<string>
}

/** Every layer of the spec, from the center outward. */
const specLayers: ReadonlyArray<SpecLayer> = Arr.flatten(spec.rings)

/** The directory of the layer the spec names `name`; the name itself if none does. */
const dirOf = (name: string): string =>
  Option.getOrElse(
    Option.map(
      Arr.findFirst(specLayers, (layer) => layer.name === name),
      (layer) => layer.dir,
    ),
    () => name,
  )

/** A layer table with each import list sorted, so order does not matter. */
const sortedTable = (table: Readonly<Record<string, ReadonlyArray<string>>>): Record<string, ReadonlyArray<string>> =>
  Rec.map(table, (imports) => Arr.sort(imports, Ord.String))

/** The spec's layers as a table from directory to imported directories. */
const specTable: Record<string, ReadonlyArray<string>> = Rec.fromEntries(
  Arr.map(specLayers, (layer) => [layer.dir, Arr.map(layer.imports, dirOf)] as const),
)

describe("architecture diagram", () => {
  it("is exactly what the generator draws from the spec", () => {
    const drawn = execFileSync("bun", ["run", "--silent", "diagram:render"], { encoding: "utf8" })
    const committed = readFileSync(`${root}/docs/diagrams/onion.svg`, "utf8")
    expect(drawn.length).toBeGreaterThan(0)
    expect(committed).toBe(drawn)
  })

  it("draws the lint layer table, edge for edge", () => {
    expect(Rec.keys(specTable).length).toBe(6)
    expect(sortedTable(specTable)).toEqual(sortedTable(layers))
  })
})
