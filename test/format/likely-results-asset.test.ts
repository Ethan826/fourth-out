import { readFileSync } from "node:fs"
import { assert, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import {
  likelyRowAt, PlayButton, type LikelySituation,
} from "../../src/domain/likely-results.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { entryText } from "../../src/format/likely-results/entry.ts"
import { decodeLikelyResults, encodeLikelyResults } from "../../src/format/likely-results/index.ts"

const asset = "assets/likely-results.txt"
const button = PlayButton.enums
const base = Base.enums
const fielder = FieldingPosition.enums
const runnerButtons = new Set<PlayButton>([
  button.Steal, button.CaughtStealing, button.WildPitch, button.PassedBall,
  button.Balk, button.Pickoff, button.PickoffCaughtStealing,
  button.DefensiveIndifference, button.OtherAdvance,
])

it("keeps the 19 PlayButton members in table code order", () => {
  expect(Object.values(PlayButton.enums)).toEqual([
    button.Single, button.Double, button.Triple, button.Ground, button.Fly,
    button.Line, button.Pop, button.Bunt, button.Error, button.FieldersChoice,
    button.Steal, button.CaughtStealing, button.WildPitch, button.PassedBall,
    button.Balk, button.Pickoff, button.PickoffCaughtStealing,
    button.DefensiveIndifference, button.OtherAdvance,
  ])
})

it("ships the full corpus table with its notice, byte limit and exact counts", () => {
  const text = readFileSync(asset, "utf8")
  expect(readFileSync(asset).byteLength).toBeLessThanOrEqual(40_000)
  expect(text.split("\n")[0]).toBe(
    "# The information used here was obtained free of charge from and is " +
    "copyrighted by Retrosheet. Interested parties may contact Retrosheet at " +
    "20 Sunset Rd., Newark, DE 19711.",
  )
  expect(text).not.toContain("\r")
  expect(text.endsWith("\n")).toBe(true)
  const result = decodeLikelyResults(text)
  assert(Result.isSuccess(result))
  const table = result.success
  expect(encodeLikelyResults(table)).toEqual(Result.succeed(text))
  const runnerRows = table.filter(({ situation }) => runnerButtons.has(situation.button))
  const wideRows = table.filter(({ situation }) => situation.fielders.length !== 0)
  expect(runnerRows).toHaveLength(170)
  expect(wideRows).toHaveLength(1344)
  expect(table.length - runnerRows.length - wideRows.length).toBe(237)
  expect(new Set(table.flatMap(({ entries }) => entries.map(entryText))).size).toBe(600)
})

const ground: LikelySituation = { button: button.Ground,
  bases: [base.First], outs: 0, fielders: [] }
const rows: ReadonlyArray<readonly [LikelySituation, ReadonlyArray<string>]> = [
  [{ ...ground, fielders: [fielder.Shortstop, fielder.SecondBase, fielder.FirstBase] },
    ["X1,X2/1B", "X1,2"]],
  [{ ...ground, fielders: [fielder.Shortstop, fielder.FirstBase] },
    ["X1,X2/1B", "X1,2", "X1,3"]],
  [{ ...ground, button: button.Single, fielders: [fielder.RightField] }, ["1,2", "1,3"]],
  [{ ...ground, button: button.Steal, bases: [base.First, base.Second], outs: 1 },
    ["-,2,3|second+third", "-,1,3|third"]],
  [{ ...ground, button: button.Bunt, fielders: [fielder.Pitcher, fielder.FirstBase] }, ["X1,2"]],
]

it("matches the specified hand-checked entries", () => {
  const decoded = decodeLikelyResults(readFileSync(asset, "utf8"))
  assert(Result.isSuccess(decoded))
  for (const [situation, expected] of rows) {
    const found = likelyRowAt(decoded.success, situation)
    assert(Option.isSome(found))
    expect(found.value.entries.slice(0, expected.length).map(entryText)).toEqual(expected)
  }
})
