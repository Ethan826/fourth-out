import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate, Struct } from "effect"
import { DestinationKind } from "../../src/domain/bases.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { PlayButton } from "../../src/domain/likely-results.ts"
import type { ResolvedDestination } from "../../src/domain/resolution.ts"
import { usualEntry } from "../../src/features/click-usual.ts"
import { seeded } from "../support/step.ts"
import { expectAct } from "./click-act-fixtures.ts"
import { choices, expectsFirstEntry } from "./click-menu-fixtures.ts"
import {
  B, First, H, Second, Third, batting, buttons, click, expectedBatter,
  expectEvent, f, loaded, marks, onFirst, results, retired, safe,
} from "./click-fixtures.ts"

const held = [safe(First), safe(Second), safe(Third)]
const forced = [safe(Second), safe(Third), safe(H)]
const allHome = [safe(H), safe(H), safe(H)]
const batterStays = { ...batting(safe(First)), batter: Option.none() }
const rows = [
  { button: buttons.Walk, result: results.Walk, batter: safe(First), runners: forced, scored: [Third] },
  { button: buttons.Strikeout, result: results.Strikeout, batter: retired(First), runners: held, scored: [] },
  { button: buttons.HitByPitch, result: results.HitByPitch, batter: safe(First), runners: forced, scored: [Third] },
  { button: buttons.IntentionalWalkSignaled, result: results.IntentionalWalkSignaled,
    batter: safe(First), runners: forced, scored: [Third] },
  { button: buttons.HomeRun, result: results.HomeRun, batter: safe(H),
    runners: allHome, scored: [Third, Second, First, B] },
  { button: buttons.InsideTheParkHomeRun, result: results.HomeRun, batter: safe(H),
    runners: allHome, scored: [Third, Second, First, B], mark: marks.InsideTheParkHomeRun },
  { button: buttons.GroundRuleDouble, result: results.GroundRuleDouble, batter: safe(Second),
    runners: [safe(Third), safe(H), safe(H)], scored: [Third, Second] },
  { button: buttons.CatchersInterference, result: results.CatchersInterference,
    batter: safe(First), runners: forced, scored: [Third], fielder: f.Catcher },
  { button: buttons.DroppedFoulFly, result: results.FoulFlyError,
    runners: held, scored: [], fielder: f.FirstBase },
]

it.each(rows)("writes the empty and loaded usual entries for $button", ({ button, batter, runners }) => {
  const empty = batter === undefined ? batterStays : batting(batter)
  expect(usualEntry(seeded({}), button)).toEqual(Option.some(empty))
  expect(usualEntry(loaded(), button)).toEqual(Option.some({ ...empty, runners }))
})

it("has no usual entry for any of the 19 table buttons", () => {
  for (const button of Object.values(PlayButton.enums)) {
    expect(usualEntry(seeded({}), button)).toEqual(Option.none())
    expect(usualEntry(loaded(), button)).toEqual(Option.none())
  }
})

it.each(rows)("records the exact usual $button with empty and loaded bases", (row) => {
  const { button, result, batter, runners, scored, fielder, mark } = row
  for (const withRunners of [false, true]) {
    const state = withRunners ? loaded() : seeded({})
    const entry = usualEntry(state, button)
    assert(Option.isSome(entry))
    const fielders = fielder === undefined ? [] : [fielder]
    const turns = mark === undefined ? [] : [mark]
    const runs = withRunners ? scored : scored.filter((origin) => origin === B)
    const offered = choices([], state, button, fielders)
    const expected = expectedBatter(state, result, { fielders, marks: turns })
    expect(offered.map(({ entry }) => entry)).toEqual([entry.value])
    expectAct(state, expectsFirstEntry(offered).act, expected)
    const applied = expectEvent(state, click(state, button, fielders, entry.value),
      expected, runs)
    assert(Option.isSome(applied.resolution))
    const { outcomes } = applied.resolution.value.play
    const ends = withRunners ? runners : []
    expect([First, Second, Third].map((base) => Option.map(outcomes[base], finish)))
      .toEqual([0, 1, 2].map((index) => Option.fromUndefinedOr(ends[index])))
    expect(Option.map(outcomes[B], finish)).toEqual(Option.fromUndefinedOr(batter))
    expect(applied.after.score[Team.enums.VisitingTeam]).toBe(runs.length)
    const next = seeded({ due: { [Team.enums.VisitingTeam]: 2 } }).plateAppearance.batter
    expect(applied.after.plateAppearance.batter)
      .toBe(batter === undefined ? state.plateAppearance.batter : next)
  }
})

const finish = ({ destination }: { readonly destination: ResolvedDestination }) => {
  if (Predicate.isTagged(destination, DestinationKind.enums.Out)) return retired(Struct.get(destination, "at"))
  if (Predicate.isTagged(destination, DestinationKind.enums.Home)) return safe(H)
  return safe(destination.base)
}

it("awards third from first on a ground-rule double", () => {
  const state = onFirst()
  const entry = batting(safe(Second), [safe(Third)])
  const applied = expectEvent(state, click(state, buttons.GroundRuleDouble, [], entry),
    expectedBatter(state, results.GroundRuleDouble, {}))
  expect(applied.after.bases[Third]).toEqual(state.bases[First])
})

it("scores all three on a home run in the third and on a ninth-inning walk-off", () => {
  const early = seeded({ inning: 3, bases: { [First]: "v6", [Third]: "v8" } })
  const late = seeded({ inning: 9, half: Half.enums.Bottom, score: [2, 1],
    bases: { [First]: "d6", [Third]: "d8" } })
  const entry = batting(safe(H), [safe(H), safe(H)])
  const runs = [Third, First, B]
  const score = (state: typeof early) => expectEvent(state, click(state, buttons.HomeRun, [], entry),
    expectedBatter(state, results.HomeRun, {}), runs).after.score
  expect(score(early)[Team.enums.VisitingTeam]).toBe(3)
  expect(score(late)[Team.enums.HomeTeam]).toBe(4)
})
