import { assert, expect, it } from "@effect/vitest"
import { RuleDivergence } from "../../src/domain/divergence.ts"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { TooManyOuts } from "../../src/features/step.ts"
import { credit, home, out, reached } from "../support/encoded.ts"
import { caughtStealing, stolenBase, wildPitch } from "../support/plays.ts"
import { seeded } from "../support/step.ts"
import {
  B, First, H, Second, Third, batting, buttons, errorCredit, expectEvent, expectedBatter,
  f, facts, firstAndThird, identity, kinds, manual, marks, onFirst, results, retired, running, safe,
} from "./click-fixtures.ts"
import { p, pitches } from "./click-act-fixtures.ts"
import { row } from "./click-menu-fixtures.ts"
import { alongside, join, offered, recorded } from "./on-pitch-fixtures.ts"
import { ballFour, strikeThree, threeBalls, twoStrikes } from "./pitch-act-fixtures.ts"

const batterOut = retired(First)
const stealSecond = alongside(batterOut, [safe(Second)], [Second])
const caughtSecond = alongside(batterOut, [retired(Second)], [Second])
const catchersThrow = { byOrigin: { [First]: { outFielders: [f.Catcher, f.Shortstop] } } }
const seedFirst = { bases: { [First]: "v6" } }
const missingFirst = { _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [] }

it("joins an unpitched strikeout and steal of second as one exact event", () => {
  const state = onFirst()
  expectEvent(state, join(state, recorded(state), buttons.Steal, stealSecond),
    expectedBatter(state, results.Strikeout, { alongside: [stolenBase(Second)] }))
})

it.each([0, 1])("joins and marks a strikeout with caught stealing at second with %i out", (outs) => {
  const state = strikeThree({ ...seedFirst, outs })
  expectEvent(state, join(state, recorded(state), buttons.CaughtStealing, caughtSecond, catchersThrow),
    expectedBatter(state, results.Strikeout, { alongside: [caughtStealing(Second)], marks: [marks.DoublePlay] }))
})

it("joins a walk and a wild pitch scoring the runner from third", () => {
  const state = ballFour({ bases: { [Third]: "v8" } })
  const entry = alongside(safe(First), [safe(H)])
  expectEvent(state, join(state, recorded(state, results.Walk), buttons.WildPitch, entry),
    expectedBatter(state, results.Walk, { alongside: [wildPitch], runners: { [Third]: home() } }), [Third])
})

it("joins a pitched intentional walk and a steal of third", () => {
  const state = pitches({ bases: { [Second]: "v7" } }, ...threeBalls, p.IntentionalBall)
  const entry = alongside(safe(First), [safe(Third)], [Third])
  expectEvent(state, join(state, recorded(state, results.IntentionalWalk), buttons.Steal, entry),
    expectedBatter(state, results.IntentionalWalk, { alongside: [stolenBase(Third)] }))
})

it("joins a steal after an automatic ball four", () => {
  const state = pitches({ bases: { [Second]: "v7" } }, ...threeBalls, p.AutomaticBall)
  const entry = alongside(safe(First), [safe(Third)], [Third])
  expectEvent(state, join(state, recorded(state, results.Walk), buttons.Steal, entry),
    expectedBatter(state, results.Walk, { alongside: [stolenBase(Third)] }))
})

it("joins a steal even on an automatic third strike", () => {
  const state = pitches(seedFirst, ...twoStrikes, p.AutomaticStrike)
  expectEvent(state, join(state, recorded(state), buttons.Steal, stealSecond),
    expectedBatter(state, results.Strikeout, { alongside: [stolenBase(Second)] }))
})

it("keeps the recorded missed count and non-out mark when joining a strikeout", () => {
  const state = pitches(seedFirst, ...twoStrikes)
  const more = { divergence: RuleDivergence.enums.MissedCountStrikeout, marks: [marks.Throw] }
  expectEvent(state, join(state, recorded(state, results.Strikeout, more), buttons.Steal, stealSecond),
    expectedBatter(state, results.Strikeout, { ...more, alongside: [stolenBase(Second)] }))
})

it("gives entry misfit, then step refusal, then missing fielders as errors are fixed", () => {
  const state = onFirst(2)
  const malformed = running([retired(Second)], [Second])
  expect(join(state, recorded(state), buttons.CaughtStealing, malformed))
    .toEqual({ _tag: kinds.Misfit, reason: ClickMisfit.enums.BatterPlace })
  expect(join(state, recorded(state), buttons.CaughtStealing, caughtSecond))
    .toEqual({ _tag: kinds.Refused, refusal: new TooManyOuts({ event: identity.ref, outs: 4 }) })
  const legal = onFirst(1)
  expect(join(legal, recorded(legal), buttons.CaughtStealing, caughtSecond)).toEqual(missingFirst)
})

it("keeps K23 fielders from the table and a hand-set entry and on a newly ordered out", () => {
  const state = onFirst()
  const fielders = [f.Catcher, f.FirstBase]
  const play = recorded(state, results.Strikeout, { fielders, runners: { [B]: out(First) } })
  const table = [row(buttons.Steal, [First], [running([safe(Second)], [Second])])]
  const expected = expectedBatter(state, results.Strikeout,
    { fielders, runners: { [B]: out(First) }, alongside: [stolenBase(Second)] })
  const [first] = offered(table, state, play, buttons.Steal)
  assert(first !== undefined)
  expectEvent(state, first.act, expected)
  expectEvent(state, join(state, play, buttons.Steal, manual(stealSecond, [B])), expected)

  const paired = firstAndThird(1)
  const k23 = recorded(paired, results.Strikeout, { fielders })
  const entry = alongside(batterOut, [retired(Second), safe(H)], [Second])
  expectEvent(paired, join(paired, k23, buttons.CaughtStealing, entry, catchersThrow),
    expectedBatter(paired, results.Strikeout, {
      fielders, alongside: [caughtStealing(Second)], marks: [marks.DoublePlay],
      runners: { [B]: out(First, { order: 1 }), [Third]: home(2), [First]: out(Second, { order: 3 }) },
    }), [Third])
})

it("orders the recorded batter out first and keeps its K23 fielders", () => {
  const state = firstAndThird(1)
  const fielders = [f.Catcher, f.FirstBase]
  const play = recorded(state, results.Strikeout, { fielders, runners: { [B]: out(First) } })
  const entry = alongside(batterOut, [retired(Second), safe(H)], [Second])
  expectEvent(state, join(state, play, buttons.CaughtStealing, entry, catchersThrow),
    expectedBatter(state, results.Strikeout, {
      fielders, alongside: [caughtStealing(Second)], marks: [marks.DoublePlay],
      runners: { [B]: out(First, { order: 1 }), [Third]: home(2), [First]: out(Second, { order: 3 }) },
    }), [Third])
})

it("clears the recorded fielders and asks only about changed batter facts", () => {
  const state = strikeThree()
  const play = recorded(state, results.Strikeout, { fielders: [f.Catcher, f.FirstBase] })
  expectEvent(state, join(state, play, buttons.WildPitch, alongside(safe(First), [])),
    expectedBatter(state, results.Strikeout, { alongside: [wildPitch], runners: { [B]: reached(First) } }))
  expect(join(state, play, undefined, batting(retired(Second))))
    .toEqual({ _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: B }], uncounted: [] })
  expect(join(state, play, undefined, batting(retired(First, true))))
    .toEqual({ _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: B }, { _tag: facts.Error, origin: B }], uncounted: [] })
})

it("uses one out with the batter safe, three outs for a triple play, and two even with no button", () => {
  const state = onFirst(2)
  const safeBatter = alongside(safe(First), [retired(Second)], [Second])
  expectEvent(state, join(state, recorded(state), buttons.CaughtStealing, safeBatter, catchersThrow),
    expectedBatter(state, results.Strikeout, { alongside: [caughtStealing(Second)], runners: { [B]: reached(First) } }))
  const twoRunners = seeded({ bases: { [First]: "v6", [Second]: "v7" } })
  const answers = { byOrigin: { ...catchersThrow.byOrigin, [Second]: { outFielders: [f.ThirdBase] } } }
  const triple = alongside(batterOut, [retired(Second), retired(Third)], [Second, Third])
  expectEvent(twoRunners, join(twoRunners, recorded(twoRunners), buttons.CaughtStealing, triple, answers),
    expectedBatter(twoRunners, results.Strikeout, {
      alongside: [caughtStealing(Second), { ...caughtStealing(Third), fielders: [f.ThirdBase] }],
      marks: [marks.TriplePlay],
    }))
  const first = onFirst()
  const manualOut = manual(batting(batterOut, [retired(Second)]), [First, B])
  expectEvent(first, join(first, recorded(first), undefined, manualOut, catchersThrow),
    expectedBatter(first, results.Strikeout, {
      marks: [marks.DoublePlay], runners: { [First]: out(Second, { credits: [credit(f.Catcher, f.Shortstop)] }) },
    }))
})

it("uses the hand-set order when the batter who ran is put out last", () => {
  const runners = { [Second]: "v7", [Third]: "v8" }
  const state = seeded({ outs: 1, bases: runners })
  const answers = { byOrigin: { [B]: { outFielders: [f.SecondBase] }, [Second]: { outFielders: [f.ThirdBase] } } }
  const entry = manual(batting(retired(Second), [retired(Third), safe(H)]), [Second, B])
  expectEvent(state, join(state, recorded(state), undefined, entry, answers),
    expectedBatter(state, results.Strikeout, { marks: [marks.DoublePlay], runners: {
      [Second]: out(Third, { order: 1, credits: [credit(f.ThirdBase)] }),
      [Third]: home(2), [B]: out(Second, { order: 3, credits: [credit(f.SecondBase)] }),
    } }), [Third])
})

it.each([1, 2])("scores from second before the batter is out at second with %i already out", (outs) => {
  const state = seeded({ outs, bases: { [Second]: "v7" } })
  const entry = manual(batting(retired(Second), [safe(H)]), [B])
  const order = outs === 2 ? 2 : undefined
  expectEvent(state, join(state, recorded(state), undefined, entry, { byOrigin: { [B]: { outFielders: [f.SecondBase] } } }),
    expectedBatter(state, results.Strikeout, { runners: {
      [Second]: home(outs === 2 ? 1 : undefined),
      [B]: out(Second, { ...(order === undefined ? {} : { order }), credits: [credit(f.SecondBase)] }),
    } }), [Second])
})

it("asks for fielders then the force on a walk and shows both exact outcomes", () => {
  const state = firstAndThird(2)
  const play = recorded(state, results.Walk)
  const entry = manual(batting(safe(First), [retired(Second), safe(H)]), [First])
  expect(join(state, play, undefined, entry)).toEqual({ ...missingFirst, uncounted: [Third] })
  expect(join(state, play, undefined, entry, catchersThrow)).toEqual({ _tag: kinds.Force, origin: First })
  for (const held of [true, false]) {
    const answers = { byOrigin: { [First]: { ...catchersThrow.byOrigin[First], forceHeld: held } } }
    expectEvent(state, join(state, play, undefined, entry, answers), expectedBatter(state, results.Walk, {
      runners: { [Third]: home(1), [First]: out(Second, {
        order: 2, credits: [credit(f.Catcher, f.Shortstop)], ...(held ? {} : { forceRemovedAtOut: true }),
      }) },
    }), held ? [] : [Third], held ? [Third] : [])
  }
})

it("records the catcher's error on a dropped third strike without a runner button", () => {
  const state = strikeThree()
  const entry = manual(batting(safe(First, true)))
  const answers = { byOrigin: { [B]: { errorFielders: [f.Catcher] } } }
  expectEvent(state, join(state, recorded(state), undefined, entry, answers),
    expectedBatter(state, results.Strikeout,
      { runners: { [B]: { ...reached(First), credits: [errorCredit(f.Catcher)] } } }))
})
