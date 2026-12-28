import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { restoredRuns } from "../../src/features/click-play.ts"
import { step } from "../../src/features/step.ts"
import { credit, home, out } from "../support/encoded.ts"
import { at, seeded } from "../support/step.ts"
import {
  B, First, H, Second, Third, balls, batting, buttons, click, expectEvent,
  expectedBatter, f, facts, fielded, firstAndThird, kinds, loaded, manual, marks,
  retired, results, safe,
} from "./click-fixtures.ts"

const oneOutAnswer = { byOrigin: { [First]: { outFielders: [f.RightField, f.ThirdBase] } } }

it.each([
  { state: firstAndThird(2), entry: [retired(Third), safe(H)],
    runs: [Third], crossings: { [Third]: home(1) }, outOrder: 2 },
  { state: loaded(2), entry: [retired(Third), safe(H), safe(H)],
    runs: [Third, Second], crossings: { [Third]: home(1), [Second]: home(2) }, outOrder: 3 },
])("counts $runs before the tag at third", (item) => {
  const entry = batting(safe(First), item.entry)
  const decision = click(item.state, buttons.Single, [f.RightField], entry, oneOutAnswer)
  expectEvent(item.state, decision, expectedBatter(item.state, results.Single, {
    fielders: [f.RightField],
    runners: { ...item.crossings, [First]: out(Third, {
      order: item.outOrder, credits: [credit(f.RightField, f.ThirdBase)],
    }) },
  }), item.runs)
})

it("places the crossing before the last out in the hand-set order", () => {
  const state = loaded(1)
  const entry = batting(safe(First), [retired(Third), retired(H), safe(H)])
  const answers = { byOrigin: {
    [First]: { outFielders: [f.ThirdBase] }, [Second]: { outFielders: [f.Catcher] },
  } }
  expectEvent(state, click(state, buttons.Single, [f.RightField],
    manual(entry, [First, Second]), answers),
  expectedBatter(state, results.Single, { fielders: [f.RightField], marks: [marks.DoublePlay],
    runners: { [First]: out(Third, { order: 1, credits: [credit(f.ThirdBase)] }),
      [Third]: home(2), [Second]: out(H, { order: 3, credits: [credit(f.Catcher)] }) } }), [Third])
})

it("places the lead runner's answered out first in a table entry", () => {
  const state = loaded(1)
  const entry = batting(safe(First), [retired(Third), retired(H), safe(H)])
  const answers = { byOrigin: {
    [First]: { outFielders: [f.ThirdBase] }, [Second]: { outFielders: [f.Catcher] },
  } }
  expectEvent(state, click(state, buttons.Single, [f.RightField], entry, answers),
    expectedBatter(state, results.Single, { fielders: [f.RightField], marks: [marks.DoublePlay],
      runners: { [Second]: out(H, { order: 1, credits: [credit(f.Catcher)] }),
        [Third]: home(2), [First]: out(Third, { order: 3, credits: [credit(f.ThirdBase)] }) },
    }), [Third])
})

it("places the clicked batter out before the crossing and the answered out", () => {
  const state = firstAndThird(1)
  const entry = batting(retired(First), [retired(First), safe(H)], [B])
  const answers = { byOrigin: { [First]: { outFielders: [f.Shortstop, f.FirstBase] } } }
  expectEvent(state, click(state, buttons.Fly, [f.Shortstop], entry, answers),
    fielded(state, balls.Fly, { fielders: [f.Shortstop], marks: [marks.DoublePlay], runners: {
      [B]: out(First, { order: 1 }), [Third]: home(2),
      [First]: out(First, { order: 3, credits: [credit(f.Shortstop, f.FirstBase)] }),
    } }), [Third])
})

it.each([
  { origin: First, fielders: [f.RightField], button: buttons.Single, result: results.Single,
    entry: batting(safe(First), [retired(Second), safe(H)]), state: firstAndThird(2) },
  { origin: B, fielders: [f.Shortstop, f.FirstBase], button: buttons.Ground,
    result: results.FieldedOut, entry: batting(retired(First), [safe(H)]),
    state: seeded({ outs: 2, bases: { [Third]: "v8" } }) },
])("asks whether the third out on $origin still cancels a crossing", (item) => {
  const { origin, state, fielders, button, result } = item
  const entry = manual(item.entry, [origin])
  const answers = { byOrigin: { [origin]: { outFielders: [f.Shortstop, f.SecondBase] } } }
  const decide = (forceHeld: boolean) => click(state, button, fielders, entry,
    { byOrigin: { [origin]: { ...answers.byOrigin[origin], forceHeld } } })
  const expected = (removed: boolean) => {
    const place = origin === B ? First : Second
    const credits = origin === B ? [] : [credit(f.Shortstop, f.SecondBase)]
    const outcome = out(place, { order: 2, credits,
      ...(removed ? { forceRemovedAtOut: true } : {}) })
    const details = { fielders, runners: { [Third]: home(1), [origin]: outcome } }
    return origin === B ? fielded(state, balls.Ground, details) :
      expectedBatter(state, result, details)
  }
  expect(click(state, button, fielders, entry, answers)).toEqual({ _tag: kinds.Force, origin })
  expectEvent(state, decide(false), expected(true), [Third])
  expectEvent(state, decide(true), expected(false), [], [Third])
  expectEvent(state, click(state, button, fielders, item.entry,
    { byOrigin: { [origin]: { ...answers.byOrigin[origin], forceHeld: false } } }),
  expected(false), [], [Third])
})

it("shows an uncounted crossing while a force out still needs fielders", () => {
  const state = firstAndThird(2)
  const entry = manual(batting(safe(First), [retired(Second), safe(H)]), [First])
  expect(click(state, buttons.Single, [f.RightField], entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [Third],
  })
})

it("does not ask about the force when the time play already counts", () => {
  const state = firstAndThird(2)
  const entry = manual(batting(safe(First), [retired(Third), safe(H)]), [First])
  expectEvent(state, click(state, buttons.Single, [f.RightField], entry, oneOutAnswer),
    expectedBatter(state, results.Single, { fielders: [f.RightField], runners: {
      [Third]: home(1), [First]: out(Third, { order: 2,
        credits: [credit(f.RightField, f.ThirdBase)] }),
    } }), [Third])
})

it("a refused or unchanged trial cannot trigger a force question", () => {
  const state = firstAndThird(2)
  const crossing = { [Third]: home(1) }
  const unchanged = fielded(state, balls.Ground, { fielders: [f.FirstBase],
    runners: { ...crossing, [B]: out(First, { order: 2 }) } })
  const refused = fielded(state, balls.Ground, { fielders: [f.FirstBase],
    runners: { ...crossing, [B]: out(Second, { order: 2, forceRemovedAtOut: true }) } })
  expect(restoredRuns([Third], step(state, at("8@A#0", unchanged)))).toEqual(Option.none())
  expect(restoredRuns([Third], step(state, at("8@A#0", refused)))).toEqual(Option.none())
})
