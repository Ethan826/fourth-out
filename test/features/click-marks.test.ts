import { expect, it } from "@effect/vitest"
import { MarkInconsistentWithOuts } from "../../src/features/step.ts"
import { credit, home, out, reached } from "../support/encoded.ts"
import { seeded } from "../support/step.ts"
import {
  B, First, H, Second, Third, balls, batting, buttons, click, expectEvent, f,
  fielded, firstAndThird, identity, kinds, manual, marks, onFirst, retired, safe,
} from "./click-fixtures.ts"

it.each([
  { button: buttons.Fly, type: balls.Fly, fielder: f.CenterField, outs: 1, scores: true },
  { button: buttons.Line, type: balls.Line, fielder: f.CenterField, outs: 1, scores: true },
  { button: buttons.Fly, type: balls.Fly, fielder: f.Shortstop, outs: 1, scores: true },
  { button: buttons.Fly, type: balls.Fly, fielder: f.CenterField, outs: 2, scores: true },
  { button: buttons.Fly, type: balls.Fly, fielder: f.CenterField, outs: 1, scores: false },
])("marks the $type to $fielder with $outs out and crossing $scores",
  ({ button, type, fielder, outs, scores }) => {
    const state = seeded({ outs, bases: { [Third]: "v8" } })
    const entry = batting(retired(First), [safe(scores ? H : Third)])
    const endsHalf = outs === 2
    const advances = scores ? { [Third]: home(endsHalf ? 1 : undefined) } : {}
    const finish = endsHalf ? { [B]: out(First, { order: 2 }) } : {}
    const sacrifice = scores && !endsHalf && fielder === f.CenterField
    expectEvent(state, click(state, button, [fielder], entry), fielded(state, type, {
      fielders: [fielder], marks: sacrifice ? [marks.SacrificeFly] : [],
      runners: { ...advances, ...finish },
    }), scores && !endsHalf ? [Third] : [], scores && endsHalf ? [Third] : [])
  })

it("puts a sacrifice fly beside a double-play mark", () => {
  const state = firstAndThird()
  const entry = batting(retired(First), [retired(First), safe(H)], [B, First])
  expectEvent(state, click(state, buttons.Fly, [f.CenterField, f.FirstBase], entry),
    fielded(state, balls.Fly, { fielders: [f.CenterField],
      marks: [marks.DoublePlay, marks.SacrificeFly], runners: {
        [First]: out(First, { credits: [credit(f.CenterField, f.FirstBase)] }),
        [Third]: home(),
      } }), [Third])
})

it("omits the sacrifice fly when the run comes from second", () => {
  const state = seeded({ outs: 1, bases: { [Second]: "v7" } })
  const entry = batting(retired(First), [safe(H)])
  expectEvent(state, click(state, buttons.Fly, [f.CenterField], entry),
    fielded(state, balls.Fly, { fielders: [f.CenterField], runners: { [Second]: home() } }),
    [Second])
})

it.each([
  { target: Second, marks: [marks.SacrificeHit], runners: { [First]: reached(Second) } },
  { target: First, marks: [], runners: {} },
])("marks a bunt only if the runner advances to $target", (fixture) => {
  const state = onFirst(1)
  const entry = batting(retired(First), [safe(fixture.target)])
  expectEvent(state, click(state, buttons.Bunt, [f.Pitcher, f.FirstBase], entry),
    fielded(state, balls.GroundBunt, {
      fielders: [f.Pitcher, f.FirstBase], marks: fixture.marks, runners: fixture.runners,
    }))
})

it.each([
  { button: buttons.Ground, type: balls.Ground },
  { button: buttons.Bunt, type: balls.GroundBunt },
])("marks a two-out $type differently for table and hand-set entries", ({ button, type }) => {
  const state = onFirst()
  const entry = batting(retired(First), [retired(Second)], [First, B])
  const clicked = [f.Shortstop, f.SecondBase, f.FirstBase]
  const runners = { [First]: out(Second, { credits: [credit(f.Shortstop, f.SecondBase)] }) }
  expectEvent(state, click(state, button, clicked, entry), fielded(state, type, {
    fielders: [f.SecondBase, f.FirstBase], marks: [marks.GroundedIntoDoublePlay], runners,
  }))
  const answers = { byOrigin: {
    [First]: { outFielders: [f.Shortstop, f.SecondBase] },
    [B]: { outFielders: [f.SecondBase, f.FirstBase] },
  } }
  expectEvent(state, click(state, button, clicked, manual(entry), answers), fielded(state, type, {
    fielders: [f.SecondBase, f.FirstBase], marks: [marks.DoublePlay], runners,
  }))
})

it("omits the sacrifice hit when the batter and a runner are out on a bunt", () => {
  const state = firstAndThird()
  const entry = batting(retired(First), [retired(Second), safe(H)], [First, B])
  expectEvent(state, click(state, buttons.Bunt, [f.Pitcher, f.Shortstop, f.FirstBase], entry),
    fielded(state, balls.GroundBunt, {
      fielders: [f.Shortstop, f.FirstBase], marks: [marks.GroundedIntoDoublePlay], runners: {
        [First]: out(Second, { credits: [credit(f.Pitcher, f.Shortstop)] }), [Third]: home(),
      },
    }), [Third])
})

it("omits the sacrifice hit when a runner is the only out on a bunt", () => {
  const state = firstAndThird()
  const entry = batting(safe(First), [retired(Second), safe(H)], [First])
  expectEvent(state, click(state, buttons.Bunt, [f.Pitcher, f.Shortstop], entry),
    fielded(state, balls.GroundBunt, { marks: [marks.ForceOut], runners: {
      [B]: reached(First), [First]: out(Second, { credits: [credit(f.Pitcher, f.Shortstop)] }),
      [Third]: home(),
    } }), [Third])
})

it("marks the table's lone runner force, and leaves the hand-set one plain", () => {
  const state = onFirst()
  const fielders = [f.Shortstop, f.SecondBase]
  const entry = batting(safe(First), [retired(Second)], [First])
  const runners = {
    [B]: reached(First), [First]: out(Second, { credits: [credit(f.Shortstop, f.SecondBase)] }),
  }
  expectEvent(state, click(state, buttons.Ground, fielders, entry),
    fielded(state, balls.Ground, { marks: [marks.ForceOut], runners }))
  const answers = { byOrigin: { [First]: { outFielders: fielders } } }
  expectEvent(state, click(state, buttons.Ground, fielders, manual(entry), answers),
    fielded(state, balls.Ground, { fielders, runners }))
})

it("marks a plain double play when both table outs need fielding answers", () => {
  const state = onFirst()
  const entry = batting(retired(First), [retired(Second)], [First, B])
  const fielders = [f.SecondBase, f.FirstBase]
  const answers = { byOrigin: {
    [First]: { outFielders: [f.Shortstop, f.SecondBase] },
    [B]: { outFielders: fielders },
  } }
  expectEvent(state, click(state, buttons.Ground, [], entry, answers),
    fielded(state, balls.Ground, { fielders, marks: [marks.DoublePlay],
      runners: { [First]: out(Second, { credits: [credit(f.Shortstop, f.SecondBase)] }) },
    }))
})

it("returns a refused force mark without trying the unmarked play", () => {
  const decision = click(onFirst(), buttons.Ground, [f.Shortstop, f.ThirdBase],
    batting(safe(First), [retired(Third)], [First]))
  expect(decision).toEqual({ _tag: kinds.Refused,
    refusal: new MarkInconsistentWithOuts({ event: identity.ref, mark: marks.ForceOut, outs: 1 }),
  })
})
