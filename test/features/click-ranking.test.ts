import { expect, it } from "@effect/vitest"
import type { ClickEntry } from "../../src/domain/click-play.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import { rankClickEntries } from "../../src/features/click-ranking.ts"
import { credit, out } from "../support/encoded.ts"
import { seeded } from "../support/step.ts"
import { expectAct } from "./click-act-fixtures.ts"
import { B, First, H, Second, Third, batting, buttons, expectedBatter, f, onFirst, retired, results, running, safe } from "./click-fixtures.ts"
import { choices, expectsFirstEntry, row } from "./click-menu-fixtures.ts"

const batterFirst = batting(retired(First), [retired(Second)], [B, First])
const batterLast = batting(retired(First), [retired(Second)], [First, B])
const oneOut = batting(retired(First), [safe(Second)])
const exactFielders = [f.Pitcher, f.SecondBase]

it("appends a broad row after the exact row and keeps only the earliest repeat", () => {
  const force = batting(safe(First), [retired(Second)], [First])
  const alternate = batting(retired(First), [safe(Third)])
  const table = [row(buttons.Ground, [First], [oneOut, alternate]),
    row(buttons.Ground, [First], [force, oneOut], 0, exactFielders)]
  expect(choices(table, onFirst(), buttons.Ground, exactFielders).map(({ entry }) => entry))
    .toEqual([force, oneOut, alternate])
  expect(choices(table, onFirst(), buttons.Ground, [f.Pitcher]).map(({ entry }) => entry))
    .toEqual([oneOut, alternate])
})

it.each([
  { button: buttons.Single, result: results.Single, base: First },
  { button: buttons.Double, result: results.Double, base: Second },
  { button: buttons.Triple, result: results.Triple, base: Third },
  { button: buttons.FieldersChoice, result: results.FieldersChoice, base: First },
])("looks up just 9 for $button and puts 9-5 on the out", ({ button, result, base }) => {
  const state = onFirst()
  const fielders = [f.RightField, f.ThirdBase] as const
  const exact = batting(safe(base), [retired(H)])
  const broad = batting(safe(base), [safe(H)])
  const table = [row(button, [First], [broad]), row(button, [First], [exact], 0, [f.RightField])]
  const offered = choices(table, state, button, fielders)
  expect(offered.map(({ entry }) => entry)).toEqual([exact, broad])
  expectAct(state, expectsFirstEntry(offered).act, expectedBatter(state, result, {
    fielders: [f.RightField], runners: { [First]: out(H, { credits: [credit(...fielders)] }) },
  }))
})

it("uses the broad runner row even with two fielders clicked", () => {
  const state = onFirst()
  const entry = running([safe(Second)], [Second])
  const alternate = running([safe(Third)], [Second])
  const table = [
    row(buttons.Steal, [First], [entry]),
    row(buttons.Steal, [First], [alternate], 0, exactFielders),
  ]
  const broad = choices(table, state, buttons.Steal)
  expect(broad.map(({ entry }) => entry)).toEqual([entry])
  const alternateBroad = [row(buttons.Steal, [First], [alternate])]
  expect(choices(alternateBroad, state, buttons.Steal).map(({ entry }) => entry))
    .toEqual([alternate])
  expect(choices(table, state, buttons.Steal, exactFielders)).toEqual(broad)
})

it("keeps the earlier equivalent entry when only one out was recorded", () => {
  const withOrder = { ...oneOut, outOrder: [B] }
  for (const [first, second] of [[withOrder, oneOut], [oneOut, withOrder]] as const) {
    const table = [row(buttons.Ground, [First], [first, second])]
    expect(choices(table, onFirst(), buttons.Ground, exactFielders).map(({ entry }) => entry)).toEqual([first])
  }
})

it("distinguishes changes to a destination, retirement, error, part bases, and order of two outs", () => {
  const original = batting(safe(First), [safe(Second)])
  const withParts = running([safe(Second), safe(H)], [Second, H])
  const distinct: ReadonlyArray<readonly [ClickEntry, ClickEntry]> = [
    [original, batting(safe(First), [safe(Third)])],
    [original, batting(safe(First), [retired(Second)])],
    [original, batting(safe(First), [safe(Second, true)])],
    [withParts, running(withParts.runners, [Third, H])],
    [withParts, running(withParts.runners, [H, Second])],
    [batterFirst, batterLast],
  ]
  for (const [left, right] of distinct) {
    expect(rankClickEntries({ button: buttons.Ground, fielders: exactFielders }, [left, right]))
      .toEqual([left, right])
  }
  const table = [row(buttons.Ground, [First], [batterFirst, batterLast])]
  expect(choices(table, onFirst(), buttons.Ground, exactFielders).map(({ entry }) => entry))
    .toEqual([batterFirst, batterLast])
})

const orders = (first: ClickEntry, ...other: ReadonlyArray<ClickEntry>) =>
  [row(buttons.Ground, [First], [first, ...other])]

it("puts the batter first for a 3-6 ground ball", () => {
  const fielders = [f.FirstBase, f.Shortstop]
  const table = orders(batterLast, oneOut, batterFirst)
  expect(choices(table, onFirst(), buttons.Ground, fielders)
    .map(({ entry }) => entry)).toEqual([batterFirst, oneOut, batterLast])
})

it("trades reversed pairs for a last 3 or a last 6 and keeps pairs already in order", () => {
  const firstBasemanLast = [f.Shortstop, f.FirstBase]
  const shortstopLast = [f.SecondBase, f.Shortstop]
  const listed = (fielders: ReadonlyArray<FieldingPosition>, first: ClickEntry, ...other: ReadonlyArray<ClickEntry>) =>
    choices(orders(first, ...other), onFirst(), buttons.Ground, fielders).map(({ entry }) => entry)
  expect(listed(firstBasemanLast, batterFirst, oneOut, batterLast)).toEqual([batterLast, oneOut, batterFirst])
  expect(listed(shortstopLast, batterLast, oneOut, batterFirst)).toEqual([batterFirst, oneOut, batterLast])
  expect(listed(shortstopLast, batterFirst, oneOut, batterLast)).toEqual([batterFirst, oneOut, batterLast])
  expect(listed(exactFielders, batterFirst, oneOut, batterLast)).toEqual([batterFirst, oneOut, batterLast])
  expect(listed(firstBasemanLast, batterFirst, oneOut)).toEqual([batterFirst, oneOut])
})

it("keeps reversed double plays in table order with one fielder, even if repeated", () => {
  const listed = (fielders: ReadonlyArray<FieldingPosition>, first: ClickEntry, second: ClickEntry) =>
    choices(orders(first, second), onFirst(), buttons.Ground, fielders).map(({ entry }) => entry)
  for (const fielders of [[f.FirstBase], [f.FirstBase, f.FirstBase]]) {
    expect(listed(fielders, batterFirst, batterLast)).toEqual([batterFirst, batterLast])
  }
  expect(listed([f.Shortstop], batterLast, batterFirst)).toEqual([batterLast, batterFirst])
  expect(listed([f.SecondBase, f.FirstBase], batterFirst, batterLast)).toEqual([batterLast, batterFirst])
  expect(listed([f.SecondBase, f.Shortstop], batterLast, batterFirst)).toEqual([batterFirst, batterLast])
})

it("trades Bunt pairs and leaves Fly pairs, different places, and different errors in order", () => {
  const lastFirstBase = [f.Shortstop, f.FirstBase]
  for (const button of [buttons.Bunt, buttons.Fly] as const) {
    const table = [row(button, [First], [batterFirst, oneOut, batterLast])]
    expect(choices(table, onFirst(), button, lastFirstBase).map(({ entry }) => entry)).toEqual(
      button === buttons.Bunt ? [batterLast, oneOut, batterFirst] : [batterFirst, oneOut, batterLast],
    )
  }
  for (const changed of [retired(Third), retired(Second, true)]) {
    const different = batting(retired(First), [changed], [First, B])
    expect(choices(orders(batterFirst, different), onFirst(), buttons.Ground, lastFirstBase)
      .map(({ entry }) => entry)).toEqual([batterFirst, different])
  }
})

it("leaves a double play without a batter out in its original order", () => {
  const state = seeded({ bases: { [First]: "v6", [Second]: "v7" } })
  const leadFirst = batting(safe(First), [retired(Second), retired(Third)], [Second, First])
  const trailFirst = { ...leadFirst, outOrder: [First, Second] }
  const table = [row(buttons.Ground, [First, Second], [leadFirst, trailFirst])]
  expect(choices(table, state, buttons.Ground, [f.Shortstop, f.FirstBase]).map(({ entry }) => entry))
    .toEqual([leadFirst, trailFirst])
})
