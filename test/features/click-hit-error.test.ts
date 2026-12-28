import { expect, it } from "@effect/vitest"
import { seeded } from "../support/step.ts"
import { credit, home, out, reached } from "../support/encoded.ts"
import {
  B, First, H, Second, Third, batting, buttons, click, errorCredit, expectEvent,
  expectedBatter, f, facts, firstAndThird, kinds, manual, marks, onFirst, retired,
  results, safe,
} from "./click-fixtures.ts"

const missingOut = (origin: typeof First | typeof Third | typeof B) =>
  ({ _tag: facts.Out, origin })

it.each([
  { button: buttons.Single, result: results.Single },
  { button: buttons.FieldersChoice, result: results.FieldersChoice },
])("uses extra fielders for exactly one $button out", ({ button, result }) => {
  const state = onFirst()
  const entry = batting(safe(First), [retired(Third)])
  expect(click(state, button, [f.RightField], entry))
    .toEqual({ _tag: kinds.Missing, facts: [missingOut(First)], uncounted: [] })
  expectEvent(state, click(state, button, [f.RightField, f.ThirdBase], entry),
    expectedBatter(state, result, { fielders: [f.RightField],
      runners: { [First]: out(Third, { credits: [credit(f.RightField, f.ThirdBase)] }) } }))
})

it.each([
  { button: buttons.Single, result: results.Single },
  { button: buttons.FieldersChoice, result: results.FieldersChoice },
])("asks for both outs on $button, in starting-base order", ({ button, result }) => {
  const state = firstAndThird()
  const entry = batting(safe(First), [retired(Third), retired(H)])
  const fielders = [f.RightField, f.ThirdBase]
  expect(click(state, button, fielders, entry)).toEqual({
    _tag: kinds.Missing, facts: [missingOut(First), missingOut(Third)], uncounted: [],
  })
  const answers = { byOrigin: { [First]: { outFielders: [f.ThirdBase] },
    [Third]: { outFielders: [f.Catcher] } } }
  expectEvent(state, click(state, button, fielders, entry, answers),
    expectedBatter(state, result, { fielders: [f.RightField], marks: [marks.DoublePlay],
      runners: { [First]: out(Third, { credits: [credit(f.ThirdBase)] }),
        [Third]: out(H, { credits: [credit(f.Catcher)] }) } }))
})

it("asks for the runner's out on the same 9-5 click set by hand", () => {
  const state = onFirst()
  const entry = manual(batting(safe(First), [retired(Third)]), [First])
  const fielders = [f.RightField, f.ThirdBase]
  expect(click(state, buttons.Single, fielders, entry))
    .toEqual({ _tag: kinds.Missing, facts: [missingOut(First)], uncounted: [] })
  const answers = { byOrigin: { [First]: { outFielders: [f.LeftField, f.ThirdBase] } } }
  expectEvent(state, click(state, buttons.Single, fielders, entry, answers),
    expectedBatter(state, results.Single, { fielders: [f.RightField],
      runners: { [First]: out(Third, { credits: [credit(f.LeftField, f.ThirdBase)] }) } }))
})

it("asks for the hand-set batter's only out until there is a second clicked fielder", () => {
  const state = seeded({})
  const entry = manual(batting(retired(Second)), [B])
  expect(click(state, buttons.Single, [f.RightField], entry))
    .toEqual({ _tag: kinds.Missing, facts: [missingOut(B)], uncounted: [] })
  expectEvent(state, click(state, buttons.Single, [f.RightField, f.Shortstop], entry),
    expectedBatter(state, results.Single, { fielders: [f.RightField],
      runners: { [B]: out(Second, { credits: [credit(f.RightField, f.Shortstop)] }) } }))
})

it("makes E6 and asks for the main error when no fielder was given", () => {
  const state = seeded({})
  const entry = batting(safe(First))
  const expected = expectedBatter(state, results.ReachedOnError, { fielders: [f.Shortstop] })
  expectEvent(state, click(state, buttons.Error, [f.Shortstop], entry), expected)
  expect(click(state, buttons.Error, [], entry, { mainError: [] }))
    .toEqual({ _tag: kinds.Missing, facts: [{ _tag: facts.MainError }], uncounted: [] })
  expectEvent(state, click(state, buttons.Error, [], entry, { mainError: [f.Shortstop] }),
    expected)
})

it("makes 5E3 with an assist and just the last fielder charged", () => {
  const state = seeded({})
  const entry = batting(safe(First))
  expectEvent(state, click(state, buttons.Error, [f.ThirdBase, f.FirstBase], entry),
    expectedBatter(state, results.FieldedOut, { runners: {
      [B]: { ...reached(First), credits: [errorCredit(f.FirstBase, f.ThirdBase)] },
    } }))
})

it.each([
  { clicked: [f.Shortstop], result: results.ReachedOnError, mainFielders: [f.Shortstop],
    main: errorCredit(f.Shortstop), putout: [f.SecondBase], group: credit(f.SecondBase) },
  { clicked: [f.ThirdBase, f.FirstBase], result: results.FieldedOut, mainFielders: [],
    main: errorCredit(f.FirstBase, f.ThirdBase),
    putout: [f.FirstBase, f.Shortstop], group: credit(f.FirstBase, f.Shortstop) },
])("places the main error before the batter's later out for $clicked", (fixture) => {
  const state = seeded({})
  const entry = batting(retired(Second))
  expect(click(state, buttons.Error, fixture.clicked, entry)).toEqual({
    _tag: kinds.Missing, facts: [missingOut(B)], uncounted: [],
  })
  const answers = { byOrigin: { [B]: { outFielders: fixture.putout } } }
  expectEvent(state, click(state, buttons.Error, fixture.clicked, entry, answers),
    expectedBatter(state, fixture.result, { fielders: fixture.mainFielders,
      runners: { [B]: out(Second, { credits: [fixture.main, fixture.group] }) } }))
})

it("keeps a separate error for the runner who scores", () => {
  const state = seeded({ bases: { [Third]: "v8" } })
  const entry = batting(safe(First), [safe(H, true)])
  const answers = { byOrigin: { [Third]: { errorFielders: [f.ThirdBase, f.Catcher] } } }
  expectEvent(state, click(state, buttons.Error, [f.Shortstop], entry, answers),
    expectedBatter(state, results.ReachedOnError, { fielders: [f.Shortstop], runners: {
      [Third]: { ...home(), credits: [errorCredit(f.Catcher, f.ThirdBase)] },
    } }), [Third])
})

it("credits a runner's error before his later out", () => {
  const state = onFirst()
  const entry = batting(safe(First), [retired(Third, true)])
  const answers = { byOrigin: { [First]: {
    errorFielders: [f.CenterField, f.Shortstop], outFielders: [f.LeftField, f.ThirdBase],
  } } }
  expectEvent(state, click(state, buttons.Single, [f.RightField], entry, answers),
    expectedBatter(state, results.Single, { fielders: [f.RightField], runners: {
      [First]: out(Third, { credits: [
        errorCredit(f.Shortstop, f.CenterField), credit(f.LeftField, f.ThirdBase),
      ] }),
    } }))
})

it("states an error credit when a runner stays at his default base", () => {
  const state = seeded({ bases: { [Second]: "v7" } })
  const fielders = [f.Shortstop]
  const ordinary = batting(safe(First), [safe(Second)])
  const withError = batting(safe(First), [safe(Second, true)])
  const answers = { byOrigin: { [Second]: { errorFielders: [f.SecondBase] } } }
  expectEvent(state, click(state, buttons.Single, fielders, ordinary),
    expectedBatter(state, results.Single, { fielders }))
  expectEvent(state, click(state, buttons.Single, fielders, withError, answers),
    expectedBatter(state, results.Single, { fielders, runners: {
      [Second]: { ...reached(Second), credits: [errorCredit(f.SecondBase)] },
    } }))
})
