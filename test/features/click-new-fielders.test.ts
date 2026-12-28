import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { BatterMayNotRun, OutcomeConflictsWithAward } from "../../src/features/step.ts"
import { crossed, reachedAt } from "../../src/features/places.ts"
import { credit, out, reached } from "../support/encoded.ts"
import { seeded } from "../support/step.ts"
import {
  B, First, H, Second, Third, batting, buttons, click, expectEvent,
  expectedBatter, f, facts, identity, kinds, loaded, manual, marks, onFirst,
  results, retired, running, safe,
} from "./click-fixtures.ts"

it.each([
  { button: buttons.HomeRun, result: results.HomeRun, end: safe(H), marks: [], runs: [B] },
  { button: buttons.InsideTheParkHomeRun, result: results.HomeRun, end: safe(H),
    marks: [marks.InsideTheParkHomeRun], runs: [B] },
  { button: buttons.GroundRuleDouble, result: results.GroundRuleDouble,
    end: safe(Second), marks: [], runs: [] },
])("stores only the first location fielder for $button", (row) => {
  const state = seeded({})
  expectEvent(state, click(state, row.button, [f.LeftField, f.RightField], batting(row.end)),
    expectedBatter(state, row.result, { fielders: [f.LeftField], marks: row.marks }), row.runs)
})

it.each([
  { button: buttons.Walk, result: results.Walk },
  { button: buttons.HitByPitch, result: results.HitByPitch },
  { button: buttons.IntentionalWalkSignaled, result: results.IntentionalWalkSignaled },
])("ignores fielders clicked for $button", ({ button, result }) => {
  const state = seeded({})
  expectEvent(state, click(state, button, [f.Catcher, f.FirstBase], batting(safe(First))),
    expectedBatter(state, result, {}))
})

it("uses an implicit catcher or the exact strikeout chain", () => {
  const state = seeded({})
  const entry = batting(retired(First))
  const chain = [f.Catcher, f.FirstBase]
  expectEvent(state, click(state, buttons.Strikeout, [], entry),
    expectedBatter(state, results.Strikeout, {}))
  expectEvent(state, click(state, buttons.Strikeout, chain, manual(entry, [B])),
    expectedBatter(state, results.Strikeout, { fielders: chain }))
  expectEvent(state, click(state, buttons.Strikeout, chain, entry),
    expectedBatter(state, results.Strikeout, { fielders: chain }))
})

const droppedThird = manual(batting(safe(First), [safe(Second)]))

it("stores no strikeout fielders when the batter reaches with two outs", () => {
  const state = onFirst(2)
  const chain = [f.Catcher, f.FirstBase]
  expectEvent(state, click(state, buttons.Strikeout, chain, droppedThird),
    expectedBatter(state, results.Strikeout, {
      runners: { [B]: reached(First), [First]: reached(Second) },
    }))
})

it("asks who retired the strikeout batter at second", () => {
  const state = seeded({})
  const entry = manual(batting(retired(Second)), [B])
  const clicked = [f.Catcher, f.FirstBase]
  const outFielders = [f.CenterField, f.Shortstop]
  expect(click(state, buttons.Strikeout, clicked, entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: B }], uncounted: [],
  })
  expectEvent(state, click(state, buttons.Strikeout, clicked, entry, {
    byOrigin: { [B]: { outFielders } },
  }), expectedBatter(state, results.Strikeout, {
    runners: { [B]: out(Second, {
      credits: [credit(f.CenterField, f.Shortstop)],
    }) },
  }))
})

it("refuses a safe strikeout batter with first occupied, one out and no recorded pitch", () => {
  expect(click(onFirst(1), buttons.Strikeout, [], droppedThird)).toEqual({
    _tag: kinds.Refused, refusal: new BatterMayNotRun({ event: identity.ref }),
  })
})

it.each([
  { button: buttons.CatchersInterference, result: results.CatchersInterference,
    entry: batting(safe(First)) },
  { button: buttons.DroppedFoulFly, result: results.FoulFlyError,
    entry: { ...running([]), partBases: Option.none() } },
])("asks for the main error on $button and charges only the last fielder", ({ button, result, entry }) => {
  const state = seeded({})
  const chain = [f.FirstBase, f.Catcher]
  expect(click(state, button, [], entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.MainError }], uncounted: [],
  })
  const expected = expectedBatter(state, result, { fielders: [f.Catcher] })
  expectEvent(state, click(state, button, [], entry, { mainError: chain }), expected)
  expectEvent(state, click(state, button, chain, entry), expected)
})

it("permits hand-set inside-the-park destinations and enforces the out-of-park award", () => {
  const state = onFirst()
  const entry = manual(batting(safe(Second), [safe(Third)]))
  expectEvent(state, click(state, buttons.InsideTheParkHomeRun, [], entry),
    expectedBatter(state, results.HomeRun, {
      marks: [marks.InsideTheParkHomeRun],
      runners: { [B]: reached(Second), [First]: reached(Third) },
    }))
  expect(click(state, buttons.HomeRun, [], entry)).toEqual({
    _tag: kinds.Refused, refusal: new OutcomeConflictsWithAward({
      event: identity.ref, origin: B, stated: reachedAt(Second), awarded: crossed,
    }),
  })
})

it.each([
  { button: buttons.HomeRun, marks: [] },
  { button: buttons.InsideTheParkHomeRun, marks: [marks.InsideTheParkHomeRun] },
])("asks who retired a runner on $button and stores separate credits", (row) => {
  const state = onFirst()
  const entry = manual(batting(safe(H), [retired(H)]), [First])
  const locations = [f.LeftField, f.RightField]
  expect(click(state, row.button, locations, entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [],
  })
  expectEvent(state, click(state, row.button, locations, entry,
    { byOrigin: { [First]: { outFielders: [f.Shortstop, f.Catcher] } } }),
  expectedBatter(state, results.HomeRun, { marks: row.marks, fielders: [f.LeftField],
    runners: { [First]: out(H, { credits: [credit(f.Shortstop, f.Catcher)] }) } }), [B])
})

it("asks who retired the inside-the-park batter despite two location clicks", () => {
  const state = seeded({})
  const entry = manual(batting(retired(H)), [B])
  const locations = [f.LeftField, f.RightField]
  const outFielders = [f.CenterField, f.Catcher]
  const button = buttons.InsideTheParkHomeRun
  expect(click(state, button, locations, entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: B }], uncounted: [],
  })
  expectEvent(state, click(state, button, locations, entry, {
    byOrigin: { [B]: { outFielders } },
  }), expectedBatter(state, results.HomeRun, {
    fielders: [f.LeftField], marks: [marks.InsideTheParkHomeRun],
    runners: { [B]: out(H, { credits: [credit(f.CenterField, f.Catcher)] }) },
  }))
})

it.each([
  { order: [First, Second], mark: marks.DoublePlay },
  { order: [First, Second, Third], mark: marks.TriplePlay },
])("sets exactly $mark on a walk with multiple outs", ({ order, mark }) => {
  const state = loaded()
  const last = order.length === 3 ? retired(H) : safe(H)
  const entry = manual(batting(safe(First), [retired(Second), retired(Third), last]), order)
  const group = [credit(f.Catcher)]
  expectEvent(state, click(state, buttons.Walk, [f.Pitcher, f.Catcher], entry, {
    byOrigin: { [First]: { outFielders: [f.Catcher] }, [Second]: { outFielders: [f.Catcher] },
      [Third]: { outFielders: [f.Catcher] } },
  }), expectedBatter(state, results.Walk, { marks: [mark], runners: {
    [First]: out(Second, { credits: group }),
    [Second]: out(Third, { credits: group }),
    ...(order.length === 3 ? { [Third]: out(H, { credits: group }) } : {}),
  } }), order.length === 3 ? [] : [Third])
})
