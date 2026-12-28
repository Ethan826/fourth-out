import { expect, it } from "@effect/vitest"
import { credit, out, reached } from "../support/encoded.ts"
import { view } from "../support/step.ts"
import {
  B, First, Second, Third, balls, batting, buttons, click, expectEvent, f,
  fielded, loaded, marks, onFirst, retired, safe,
} from "./click-fixtures.ts"

it("records the 6-4-3 example and ends the half", () => {
  const state = onFirst(1)
  const entry = batting(retired(First), [retired(Second)], [First, B])
  const decision = click(state, buttons.Ground, [f.Shortstop, f.SecondBase, f.FirstBase], entry)
  const applied = expectEvent(state, decision, fielded(state, balls.Ground, {
    fielders: [f.SecondBase, f.FirstBase],
    marks: [marks.GroundedIntoDoublePlay],
    runners: { [First]: out(Second, { credits: [credit(f.Shortstop, f.SecondBase)] }) },
  }))
  expect(view(applied.after)).toMatchObject({ inn: "B1", bases: "- - -", out: 0 })
})

it.each([
  { clicked: [f.SecondBase, f.FirstBase, f.Shortstop], batter: [f.SecondBase, f.FirstBase],
    runner: credit(f.FirstBase, f.Shortstop) },
  { clicked: [f.Shortstop, f.FirstBase], batter: [f.Shortstop],
    runner: credit(f.Shortstop, f.FirstBase) },
  { clicked: [f.FirstBase], batter: [f.FirstBase], runner: credit(f.FirstBase) },
  { clicked: [f.FirstBase, f.Shortstop, f.FirstBase, f.Shortstop], batter: [f.FirstBase],
    runner: credit(f.FirstBase, f.Shortstop, f.FirstBase, f.Shortstop) },
  { clicked: [f.Shortstop, f.Shortstop, f.FirstBase], batter: [f.Shortstop],
    runner: credit(f.Shortstop, f.FirstBase) },
])("divides a batter-first chain $clicked", ({ clicked, batter, runner }) => {
  const state = onFirst()
  const entry = batting(retired(First), [retired(Second)], [B, First])
  expectEvent(state, click(state, buttons.Ground, clicked, entry),
    fielded(state, balls.Ground, { fielders: batter, marks: [marks.GroundedIntoDoublePlay],
      runners: { [First]: out(Second, { credits: [runner] }) } }))
})

it("credits the catch and the throw back on a line drive", () => {
  const state = onFirst()
  const entry = batting(retired(First), [retired(First)], [B, First])
  const clicked = [f.Shortstop, f.Catcher, f.FirstBase]
  expectEvent(state, click(state, buttons.Line, clicked, entry), fielded(state, balls.Line, {
    fielders: [f.Shortstop], marks: [marks.LinedIntoDoublePlay],
    runners: { [First]: out(First, { credits: [credit(f.Shortstop, f.Catcher, f.FirstBase)] }) },
  }))
})

it.each([
  { button: buttons.Fly, type: balls.Fly, fielders: [f.LeftField],
    first: credit(f.LeftField, f.FirstBase), second: credit(f.FirstBase, f.SecondBase, f.ThirdBase) },
  { button: buttons.Ground, type: balls.Ground, fielders: [f.LeftField, f.FirstBase],
    first: credit(f.FirstBase, f.SecondBase), second: credit(f.SecondBase, f.ThirdBase) },
])("divides four fielders on a $type triple play", (fixture) => {
  const state = loaded()
  const clicked = [f.LeftField, f.FirstBase, f.SecondBase, f.ThirdBase]
  const entry = batting(retired(First), [retired(First), retired(Second), safe(Third)],
    [B, First, Second])
  const applied = expectEvent(state, click(state, fixture.button, clicked, entry),
    fielded(state, fixture.type, { fielders: fixture.fielders, marks: [marks.TriplePlay],
      runners: { [First]: out(First, { credits: [fixture.first] }),
        [Second]: out(Second, { credits: [fixture.second] }) } }))
  expect(view(applied.after)).toMatchObject({ inn: "B1", out: 0 })
})

it("uses the table fallback only for the batter's out at first", () => {
  const state = onFirst()
  const entry = batting(retired(First), [safe(Second)])
  expectEvent(state, click(state, buttons.Pop, [f.FirstBase], entry),
    fielded(state, balls.Pop, { fielders: [f.FirstBase], runners: { [First]: reached(Second) } }))
})

it("uses the usual split when the first baseman starts a ground-ball triple play", () => {
  const state = loaded()
  const clicked = [f.FirstBase, f.Shortstop, f.SecondBase, f.ThirdBase]
  const entry = batting(retired(First), [retired(Second), retired(Third), safe(Third)],
    [B, First, Second])
  expectEvent(state, click(state, buttons.Ground, clicked, entry),
    fielded(state, balls.Ground, {
      fielders: [f.FirstBase, f.Shortstop], marks: [marks.TriplePlay], runners: {
        [First]: out(Second, { credits: [credit(f.Shortstop, f.SecondBase)] }),
        [Second]: out(Third, { credits: [credit(f.SecondBase, f.ThirdBase)] }),
      },
    }))
})
