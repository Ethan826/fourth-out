import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Option } from "effect"
import { Base, PlateBase } from "../../src/domain/bases.ts"
import { likelyRowAt, PlayButton, type LikelyEntry,
  type LikelySituation } from "../../src/domain/likely-results.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeLikelyResults } from "../../src/format/likely-results/index.ts"
import { entryText } from "../../src/format/likely-results/entry.ts"
import { addLikelyFile, addLikelyObservation, emptyLikelyBuild,
  likelyTable } from "../../tools/chadwick/likely-build.ts"
import { checkFileWithReplays, type CheckedFile } from
  "../../tools/chadwick/report.ts"
import { success } from "../support/decisions.ts"
import { csv } from "./fixtures.ts"
import { leftGame } from "./left-game.ts"

const button = PlayButton.enums
const base = Base.enums
const plate = PlateBase.enums
const fielder = FieldingPosition.enums
const broad: LikelySituation = { button: button.Single, bases: [base.First],
  outs: 0, fielders: [] }

const singleTo = (base: PlateBase): LikelyEntry => ({
  batter: Option.some({ base: plate.First, retired: false, onError: false }),
  runners: [{ base, retired: false, onError: false }],
  outOrder: [], partBases: Option.none(),
})

const observation = (position: FieldingPosition, base: PlateBase) =>
  ({ situation: { ...broad, fielders: [position] }, entry: singleTo(base) })
const second = observation(fielder.RightField, plate.Second)
const third = observation(fielder.LeftField, plate.Third)
const textsAt = (
  table: ReturnType<typeof likelyTable>, situation: LikelySituation,
) => {
  const row = likelyRowAt(table, situation)
  assert(Option.isSome(row))
  return row.value.entries.map(entryText)
}

it("changes the broad ranking at the 29/30 fielder cutoff", () => {
  const withThird = Arr.reduce(
    Arr.replicate(third, 29), emptyLikelyBuild, addLikelyObservation)
  const tied = Arr.reduce(
    Arr.replicate(second, 29), withThird, addLikelyObservation)
  const before = likelyTable(tied)
  expect(likelyRowAt(before, third.situation)).toEqual(Option.none())
  expect(likelyRowAt(before, second.situation)).toEqual(Option.none())
  expect(textsAt(before, broad)).toEqual(["1,2", "1,3"])
  const after = likelyTable(addLikelyObservation(tied, third))
  expect(textsAt(after, broad)).toEqual(["1,3", "1,2"])
  expect(textsAt(after, third.situation)).toEqual(["1,3"])
  expect(likelyRowAt(after, second.situation)).toEqual(Option.none())
})

it("ranks by count first and then entry text in code-unit order", () => {
  const home = observation(fielder.CenterField, plate.HomePlate)
  const build = Arr.reduce([third, second, home, home], emptyLikelyBuild,
    addLikelyObservation)
  expect(textsAt(likelyTable(build), broad)).toEqual(["1,H", "1,2", "1,3"])
})

it("ranks twelve equal counts by entry text in code-unit order", () => {
  const destinations = [plate.HomePlate, plate.Third, plate.Second]
  const places = [true, false].flatMap((retired) => destinations.flatMap((base) => [
    { base, retired, onError: true }, { base, retired, onError: false },
  ]))
  const entries = places.map((place) => ({ ...singleTo(place.base), runners: [place] }))
  const expected = ["1,2", "1,2e", "1,3", "1,3e", "1,H", "1,He",
    "1,X2", "1,X2e", "1,X3", "1,X3e", "1,XH", "1,XHe"]
  expect(entries.map(entryText)).toEqual([...expected].reverse())
  const observations = entries.map((entry) => ({ situation: broad, entry }))
  const build = Arr.reduce(observations, emptyLikelyBuild, addLikelyObservation)
  expect(textsAt(likelyTable(build), broad)).toEqual(expected)
})

const checked = (
  id: string, changed: boolean, refused: boolean,
): CheckedFile => {
  const { events, rows } = leftGame()
  const changedEvents = changed ? events
    .replace("v1,??,,S\n", "v1,??,,D\n")
    .replace("v2,??,,S.1-2\n", "v2,??,,S\n") : events
  const corrected = rows.map((row, index) => ({
    ...row, GAME_ID: id,
    ...(row.EVENT_CD === "2" ? { BATTEDBALL_CD: "F" } : {}),
    ...(changed && index === 0 ? { EVENT_CD: "21", BAT_DEST_ID: "2" } : {}),
    ...(changed && index === 1 ? {
      BASE1_RUN_ID: "", BASE2_RUN_ID: "v1", RUN1_DEST_ID: "0", RUN2_DEST_ID: "2",
    } : {}),
    ...(refused && index === 5 ? { BAT_ID: "wrong" } : {}),
  }))
  return checkFileWithReplays(changedEvents.replace("TEST2023001", id),
    csv(corrected), 2023)
}

it("uses pre-play bases and outs and keeps an unmentioned runner", () => {
  const game = checked("TEST2023001", false, false)
  expect(game.results[0]?.kind).toBe("agrees")
  const table = likelyTable(success(addLikelyFile(emptyLikelyBuild, game)))
  const situation: LikelySituation = { button: button.FieldersChoice,
    bases: [base.First, base.Second], outs: 2, fielders: [] }
  expect(textsAt(table, situation)).toEqual(["1,1,X3"])
})

it("writes the same bytes after reordering files and ignores refused games", () => {
  const first = checked("AAA2023001", false, false)
  const second = checked("BBB2023001", true, false)
  const refused = checked("CCC2023001", false, true)
  expect(first.results[0]?.kind).toBe("agrees")
  expect(second.results[0]?.kind).toBe("agrees")
  expect(refused.results[0]?.kind).toBe("differs:dueBatter")
  const left = success(addLikelyFile(emptyLikelyBuild, first))
  const right = success(addLikelyFile(emptyLikelyBuild, second))
  const emptyBases = { ...broad, bases: [] }
  expect(textsAt(likelyTable(left), emptyBases)).toEqual(["1"])
  const double = { ...emptyBases, button: button.Double }
  expect(textsAt(likelyTable(right), double)).toEqual(["2"])
  const both = success(addLikelyFile(left, second))
  const reordered = success(addLikelyFile(right, first))
  expect(encodeLikelyResults(likelyTable(reordered)))
    .toEqual(encodeLikelyResults(likelyTable(both)))
  const withRefused = success(addLikelyFile(both, refused))
  expect(withRefused).toEqual({ ...both, gamesSkipped: 1 })
  expect(withRefused.gamesUsed).toBe(2)
})
