import { assert, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Team } from "../../src/domain/game.ts"
import { PlayButton, likelyRowAt } from "../../src/domain/likely-results.ts"
import { credit, out } from "../support/encoded.ts"
import { expectAct, p, pitches } from "./click-act-fixtures.ts"
import { B, First, Second, Third, balls, batting, buttons, f, fielded, marks, retired, safe } from "./click-fixtures.ts"
import { baseSets, choices, expectsFirstEntry, row, runnerButtons, shippedTable } from "./click-menu-fixtures.ts"

const table = shippedTable()
const outsBefore = [0, 1, 2] as const
const emptyUsual: Readonly<Partial<Record<PlayButton, ReturnType<typeof safe>>>> = {
  [buttons.Single]: safe(First), [buttons.Double]: safe(Second), [buttons.Triple]: safe(Third),
  [buttons.Ground]: retired(First), [buttons.Fly]: retired(First), [buttons.Line]: retired(First),
  [buttons.Pop]: retired(First), [buttons.Bunt]: retired(First),
}

it("ships every required broad row, the usual empty-base first entries, and 19 missing runner rows", () => {
  const missingRunnerRows = []
  for (const button of Object.values(PlayButton.enums)) {
    for (const bases of baseSets) {
      for (const outs of outsBefore) {
        const situation = { button, bases, outs, fielders: [] }
        const found = likelyRowAt(table, situation)
        if (runnerButtons.includes(button)) {
          if (bases.length > 0 && Option.isNone(found)) missingRunnerRows.push(situation)
        } else if (button !== buttons.FieldersChoice || bases.length > 0) {
          assert(Option.isSome(found), JSON.stringify(situation))
        }
      }
    }
  }
  for (const { situation, entries: [first] } of table) {
    if (situation.bases.length > 0 || situation.button === buttons.Error) continue
    expect(first.batter).toEqual(Option.fromUndefinedOr(emptyUsual[situation.button]))
  }
  expect(missingRunnerRows).toHaveLength(19)
  expect(missingRunnerRows).toContainEqual({ button: buttons.Steal, outs: 0,
    bases: [First, Second, Third], fielders: [] })
})

const lemonOnFirst = () => pitches({ outs: 1, bases: { [First]: "d1" },
  due: { [Team.enums.VisitingTeam]: 2 } }, p.Ball, p.CalledStrike, p.InPlay)
const chain = [f.Shortstop, f.SecondBase, f.FirstBase]

it("starts the shipped BCX 6-4-3 choices with the design's entries and records 64(1)3/G/GDP", () => {
  const state = lemonOnFirst()
  const offered = choices(table, state, buttons.Ground, chain)
  expect(offered.slice(0, 3).map(({ entry }) => entry)).toEqual([
    batting(retired(First), [retired(Second)], [First, B]),
    batting(retired(First), [safe(Second)]),
    batting(safe(First), [retired(Second)], [First]),
  ])
  expectAct(state, expectsFirstEntry(offered).act, fielded(state, balls.Ground, {
    fielders: [f.SecondBase, f.FirstBase], marks: [marks.GroundedIntoDoublePlay],
    runners: { [First]: out(Second, { credits: [credit(f.Shortstop, f.SecondBase)] }) },
  }))
})

it("collapses a repeated 6 in 6-6-4-3 without collapsing the second 3 in 3-6-3", () => {
  const state = lemonOnFirst()
  const expected = choices(table, state, buttons.Ground, chain)
  expect(expected.length).toBeGreaterThan(0)
  expect(choices(table, state, buttons.Ground, [f.Shortstop, ...chain])).toEqual(expected)

  const repeated = [f.FirstBase, f.Shortstop, f.FirstBase]
  const exact = batting(retired(First), [retired(Second)], [First, B])
  const broad = batting(retired(First), [safe(Second)])
  const distinct = [row(buttons.Ground, [First], [broad], 1),
    row(buttons.Ground, [First], [exact], 1, repeated)]
  expect(choices(distinct, state, buttons.Ground, repeated).map(({ entry }) => entry))
    .toEqual([exact, broad])
})
