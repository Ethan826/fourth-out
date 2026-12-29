import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { BalkAlongsideBatterPlay } from "../../src/features/step.ts"
import { home, out, reached } from "../support/encoded.ts"
import { caughtStealing, pickoff } from "../support/plays.ts"
import { p, pitches } from "./click-act-fixtures.ts"
import {
  B, First, H, Second, Third, buttons, expectEvent, expectedBatter, f, facts, firstAndThird,
  identity, kinds, marks, onFirst, results, retired, running, safe,
} from "./click-fixtures.ts"
import { row } from "./click-menu-fixtures.ts"
import { alongside, join, offered, recorded, withBatter } from "./on-pitch-fixtures.ts"
import { ballFour, strikeThree, twoStrikes } from "./pitch-act-fixtures.ts"

const batterOut = retired(First)
const batterSafe = safe(First)
const onSecond = { bases: { [Second]: "v7" } }
const fromFirst = { bases: { [First]: "v6" } }
const wildButtons = [buttons.WildPitch, buttons.PassedBall] as const

it("reads the runner row from before the batter result and replays every listed choice", () => {
  const state = ballFour(fromFirst)
  const event = recorded(state, results.Walk)
  const toThird = running([safe(Third)])
  const homeRun = running([safe(H)])
  const table = [
    row(buttons.WildPitch, [First], [toThird, homeRun]),
    row(buttons.WildPitch, [First, Second], [running([safe(Second), safe(H)])]),
  ]
  const list = offered(table, state, event, buttons.WildPitch)
  expect(list.map(({ entry }) => entry)).toEqual([toThird, homeRun].map((entry) => withBatter(batterSafe, entry)))
  for (const { entry, act } of list) {
    expect(join(state, event, buttons.WildPitch, entry)).toEqual(act)
    expect(Predicate.isTagged(act, kinds.Ready)).toBe(true)
  }
})

it("drops repeat, refused and uncounted rows in order while keeping two fielding questions", () => {
  const state = firstAndThird(2)
  const event = recorded(state)
  const tag = running([retired(Third), safe(H)])
  const occupied = running([safe(First), safe(Third)])
  const forced = running([retired(Second), safe(H)])
  const error = running([safe(Second, true), safe(Third)])
  const table = [row(buttons.WildPitch, [First, Third], [tag, tag, occupied, forced, error], 2)]
  const tagAct = { _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [] }
  const errorAct = { _tag: kinds.Missing, facts: [{ _tag: facts.Error, origin: First }], uncounted: [] }
  expect(Predicate.isTagged(join(state, event, buttons.WildPitch, withBatter(batterSafe, occupied)),
    kinds.Refused)).toBe(true)
  expect(join(state, event, buttons.WildPitch, withBatter(batterSafe, forced)))
    .toEqual({ ...tagAct, uncounted: [Third] })
  const list = offered(table, state, event, buttons.WildPitch)
  expect(list).toEqual([{ entry: withBatter(batterSafe, tag), act: tagAct },
    { entry: withBatter(batterSafe, error), act: errorAct }])
  for (const { entry, act } of list) expect(join(state, event, buttons.WildPitch, entry)).toEqual(act)
})

it("orders a listed strikeout before the run and the third out on the runner", () => {
  const state = firstAndThird(1)
  const event = recorded(state)
  const entry = running([retired(Second), safe(H)], [Second])
  const table = [row(buttons.CaughtStealing, [First, Third], [entry], 1)]
  const [first] = offered(table, state, event, buttons.CaughtStealing)
  assert(first !== undefined)
  expect(first.entry).toEqual(withBatter(batterOut, entry))
  expectEvent(state, join(state, event, buttons.CaughtStealing, first.entry, {
    byOrigin: { [First]: { outFielders: [f.Catcher, f.Shortstop] } },
  }), expectedBatter(state, results.Strikeout, {
    marks: [marks.DoublePlay], alongside: [caughtStealing(Second)],
    runners: { [B]: out(First, { order: 1 }), [Third]: home(2), [First]: out(Second, { order: 3 }) },
  }), [Third])
})

it("filters a walk's usual award and a third-out steal that leaves the same situation", () => {
  const usual = running([safe(Second)])
  const extra = running([safe(Third)])
  const table = [row(buttons.WildPitch, [First], [usual, extra])]
  const state = ballFour(fromFirst)
  expect(offered(table, state, recorded(state, results.Walk), buttons.WildPitch).map(({ entry }) => entry))
    .toEqual([withBatter(batterSafe, extra)])
  const twoRunners = ballFour({ bases: { [First]: "v6", [Third]: "v8" } })
  const crossing = running([safe(Second), safe(H)])
  const crossingTable = [row(buttons.WildPitch, [First, Third], [crossing])]
  expect(offered(crossingTable, twoRunners, recorded(twoRunners, results.Walk), buttons.WildPitch)
    .map(({ entry }) => entry)).toEqual([withBatter(batterSafe, crossing)])
  const ending = strikeThree({ ...fromFirst, outs: 2 })
  const steal = running([safe(Second)], [Second])
  expect(Predicate.isTagged(join(ending, recorded(ending), buttons.Steal, withBatter(batterOut, steal)),
    kinds.Ready)).toBe(true)
  expect(offered([row(buttons.Steal, [First], [steal], 2)], ending, recorded(ending), buttons.Steal)).toEqual([])
})

it.each(wildButtons)("offers the batter at first on %s with empty bases, except on a dead third strike", (button) => {
  const state = strikeThree()
  const event = recorded(state)
  const list = offered([], state, event, button)
  expect(list.map(({ entry }) => entry)).toEqual([alongside(batterSafe, [])])
  for (const { act, entry } of list) expect(join(state, event, button, entry)).toEqual(act)
  for (const outcome of [p.FoulTip, p.FoulBunt, p.AutomaticStrike]) {
    const dead = pitches({}, ...twoStrikes, outcome)
    expect(offered([], dead, recorded(dead), button)).toEqual([])
  }
})

it.each(wildButtons)("tries the safe batter on %s, then falls back only when he may not run", (button) => {
  const emptyFirst = strikeThree(onSecond)
  const firstOccupied = strikeThree(fromFirst)
  const twoOut = strikeThree({ ...fromFirst, outs: 2 })
  const advancing = running([safe(Third)])
  const score = running([safe(H)])
  const toSecond = running([safe(Second)])
  const table = [
    row(button, [Second], [advancing, score]),
    row(button, [First], [toSecond, advancing]),
    row(button, [First], [toSecond, advancing], 2),
  ]
  expect(offered(table, emptyFirst, recorded(emptyFirst), button).map(({ entry }) => entry))
    .toEqual([advancing, score].map((entry) => withBatter(batterSafe, entry)))
  expect(offered(table, firstOccupied, recorded(firstOccupied), button).map(({ entry }) => entry))
    .toEqual([toSecond, advancing].map((entry) => withBatter(batterOut, entry)))
  expect(offered(table, twoOut, recorded(twoOut), button).map(({ entry }) => entry))
    .toEqual([toSecond, advancing].map((entry) => withBatter(batterSafe, entry)))
})

it.each(wildButtons)("does not retry with the batter out after a collision on %s", (button) => {
  const state = strikeThree(onSecond)
  const event = recorded(state)
  const backToFirst = running([safe(First)])
  expect(Predicate.isTagged(join(state, event, button, withBatter(batterOut, backToFirst)), kinds.Ready)).toBe(true)
  expect(Predicate.isTagged(join(state, event, button, withBatter(batterSafe, backToFirst)), kinds.Refused)).toBe(true)
  expect(offered([row(button, [Second], [backToFirst])], state, event, button)).toEqual([])
})

it("leaves the batter as recorded on other buttons, walks and an already safe strikeout", () => {
  const state = strikeThree(onSecond)
  const steal = running([safe(Third)], [Third])
  expect(offered([row(buttons.Steal, [Second], [steal])], state, recorded(state), buttons.Steal)
    .map(({ entry }) => entry.batter)).toEqual([Option.some(batterOut)])
  const walk = ballFour(onSecond)
  const moved = running([safe(Third)])
  const table = [row(buttons.WildPitch, [Second], [moved])]
  expect(offered(table, walk, recorded(walk, results.Walk), buttons.WildPitch)
    .map(({ entry }) => entry.batter)).toEqual([Option.some(batterSafe)])
  const safeSecond = recorded(state, results.Strikeout, {
    runners: { [B]: reached(Second), [Second]: reached(Third) },
  })
  const farther = [row(buttons.WildPitch, [Second], [running([safe(H)])])]
  expect(offered(farther, state, safeSecond, buttons.WildPitch).map(({ entry }) => entry.batter))
    .toEqual([Option.some(safe(Second))])
})

it("keeps a pickoff on the pitch and lets the step refuse a balk beside the result", () => {
  const state = onFirst()
  const event = recorded(state)
  const picked = running([retired(First)], [First])
  const advanced = running([safe(Second)])
  const table = [row(buttons.Pickoff, [First], [picked]), row(buttons.Balk, [First], [advanced])]
  const [first] = offered(table, state, event, buttons.Pickoff)
  assert(first !== undefined)
  expect(first.entry).toEqual(withBatter(batterOut, picked))
  expectEvent(state, join(state, event, buttons.Pickoff, first.entry, {
    byOrigin: { [First]: { outFielders: [f.Pitcher, f.FirstBase] } },
  }), expectedBatter(state, results.Strikeout, { alongside: [pickoff(First)], marks: [marks.DoublePlay] }))
  expect(offered(table, state, event, buttons.Balk)).toEqual([])
  expect(join(state, event, buttons.Balk, withBatter(batterOut, advanced)))
    .toEqual({ _tag: kinds.Refused, refusal: new BalkAlongsideBatterPlay({ event: identity.ref }) })
})
