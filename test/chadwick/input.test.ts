import { expect, it } from "@effect/vitest"
import { Array as Arr, String as Str } from "effect"
import { csvFields, readGames, type Row } from "../../tools/chadwick/input.ts"
import { rowsForGames } from "../../tools/chadwick/report.ts"

/** The CSV loop from fcf6188, kept as the oracle for malformed inputs too. */
const originalCsvFields = (input: string): Array<string> => {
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

it("matches the old CSV loop for four-symbol strings up to length six", () => {
  const alphabet = ['"', ",", "a", " "]
  const extendInputs = (prefixes: ReadonlyArray<string>) =>
    Arr.cartesianWith(prefixes, alphabet, Str.concat)
  const inputsByLength = Arr.scan(Arr.range(1, 6), [Str.empty], extendInputs)
  const sameFields = Arr.makeEquivalence(Str.Equivalence)
  const differs = (input: string) =>
    !sameFields(csvFields(input), originalCsvFields(input))
  expect(Arr.filter(Arr.flatten(inputsByLength), differs)).toEqual(Arr.empty())
})

it("keeps consecutive games with the same identifier in file order", () => {
  const lines = ["id,A", "info,visteam,Z", "id,A", "info,visteam,B"]
  expect(readGames(Arr.join(lines, "\n"))).toEqual([
    { id: "A", records: [
      { lineNumber: 1, fields: ["id", "A"] },
      { lineNumber: 2, fields: ["info", "visteam", "Z"] },
    ] },
    { id: "A", records: [
      { lineNumber: 3, fields: ["id", "A"] },
      { lineNumber: 4, fields: ["info", "visteam", "B"] },
    ] },
  ])
})

const games = readGames([
  "id,A", "play,1,0,v1,00,,S", "play,1,0,v2,00,,8",
  "id,B", "play,1,0,v1,00,,S", "play,1,0,v2,00,,8",
].join("\n"))

const event = (GAME_ID: string, EVENT_ID: string): Row =>
  ({ GAME_ID, EVENT_ID })
const initialA = event("A", "1")
const laterA = event("A", "2")
const initialB = event("B", "1")
const laterB = event("B", "2")
const extra = event("surplus", "3")

it.each([
  { scenario: "a missing row", slices: [[initialA], [initialB, laterB]] },
  { scenario: "a later game's row followed by a current row",
    slices: [[laterB, laterA], [initialB, laterB]] },
  { scenario: "a later game's stray row immediately before its first event",
    slices: [[initialA, laterB], [initialB, laterB]] },
  { scenario: "surplus rows after the last game",
    slices: [[initialA, laterA], [initialB, laterB, extra]] },
])("assigns whole slices for $scenario", ({ slices }) => {
  const paired = rowsForGames(games, slices.flat())
  expect(paired.map(({ game }) => game.id)).toEqual(["A", "B"])
  expect(paired.map(({ rows }) => rows)).toEqual(slices)
})
