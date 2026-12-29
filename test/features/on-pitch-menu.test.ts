import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { ClickButtonRefusalKind } from "../../src/domain/click-menu.ts"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { runnerButtonsAfter } from "../../src/features/runner-buttons-after.ts"
import { reached } from "../support/encoded.ts"
import { stolenBase, wildPitch } from "../support/plays.ts"
import { seeded } from "../support/step.ts"
import {
  B, First, Second, Third, batting, buttons, expectEvent, expectedBatter, f, facts, identity, kinds,
  manual, onFirst, results, retired, running, safe,
} from "./click-fixtures.ts"
import { refusalAt, row } from "./click-menu-fixtures.ts"
import { alongside, join, offered, recorded, recordedAfter, startEntry } from "./on-pitch-fixtures.ts"

const refusal = { _tag: ClickButtonRefusalKind.enums.NobodyOnBase }
const partBases = { _tag: kinds.Misfit, reason: ClickMisfit.enums.PartBases }
const batterOut = retired(First)
const fromFirst = running([safe(Second)], [Second])

it("returns ready and missing-facts first choices as whole hand-set starts", () => {
  const state = seeded({ bases: { [Second]: "v7" } })
  const event = recorded(state)
  const next = running([safe(Third)])
  const table = [row(buttons.WildPitch, [Second], [next])]
  const start = startEntry(table, state, event, buttons.WildPitch)
  expect(start).toEqual(manual(alongside(safe(First), [safe(Third)])))
  expect(join(state, event, buttons.WildPitch, start)).toEqual(
    offered(table, state, event, buttons.WildPitch)[0]?.act)
  expectEvent(state, join(state, event, buttons.WildPitch, start),
    expectedBatter(state, results.Strikeout, { alongside: [wildPitch], runners: {
      [B]: reached(First),
      [Second]: reached(Third),
    } }))

  const first = onFirst()
  const strike = recorded(first)
  const caught = running([retired(Second)], [Second])
  const withQuestion = [row(buttons.CaughtStealing, [First], [caught])]
  const asked = startEntry(withQuestion, first, strike, buttons.CaughtStealing)
  expect(asked).toEqual(manual(alongside(batterOut, [retired(Second)], [Second]), [B, First]))
  expect(join(first, strike, buttons.CaughtStealing, asked)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [],
  })
})

it("starts from the recorded K23 with no button or no rule-table choice", () => {
  const state = onFirst()
  const fielders = [f.Catcher, f.FirstBase]
  const event = recorded(state, results.Strikeout, { fielders })
  const bare = startEntry([], state, event)
  expect(bare).toEqual(manual(batting(batterOut, [safe(First)]), [B]))
  expectEvent(state, join(state, event, undefined, bare),
    expectedBatter(state, results.Strikeout, { fielders }))
  const steal = startEntry([], state, event, buttons.Steal)
  expect(steal).toEqual(manual(alongside(batterOut, [safe(First)]), [B]))
  expect(join(state, event, buttons.Steal, steal)).toEqual(partBases)
  expect(join(state, event, undefined, steal)).toEqual(partBases)
  const fixed = { ...steal, runners: [safe(Second)], partBases: Option.some([Second]) }
  expectEvent(state, join(state, event, buttons.Steal, fixed),
    expectedBatter(state, results.Strikeout, { fielders, alongside: [stolenBase(Second)] }))
})

it("distinguishes on-pitch only, next at-bat only, both, and neither", () => {
  const empty = seeded({})
  const strike = recorded(empty)
  const walk = recorded(empty, results.Walk)
  const first = onFirst()
  const onFirstStrike = recorded(first)
  const table = [row(buttons.Steal, [First], [fromFirst])]
  const status = (
    state: typeof empty, event: typeof strike, button: typeof buttons.Steal | typeof buttons.WildPitch,
  ) => runnerButtonsAfter(table, state, event, recordedAfter(state, event), identity)
    .find((each) => each.button === button)
  expect(status(empty, strike, buttons.WildPitch)).toEqual({
    button: buttons.WildPitch, onPitch: true, nextAtBat: false, refusal: Option.none(),
  })
  expect(status(empty, walk, buttons.Steal)).toEqual({
    button: buttons.Steal, onPitch: false, nextAtBat: true, refusal: Option.none(),
  })
  expect(status(first, onFirstStrike, buttons.Steal)).toEqual({
    button: buttons.Steal, onPitch: true, nextAtBat: true, refusal: Option.none(),
  })
  expect(status(empty, strike, buttons.Steal)).toEqual({
    button: buttons.Steal, onPitch: false, nextAtBat: false, refusal: Option.some(refusal),
  })
})

it("returns all nine statuses in display order with the after-state refusal", () => {
  const state = onFirst()
  const event = recorded(state)
  const table = [
    row(buttons.Steal, [First], [fromFirst]),
    row(buttons.CaughtStealing, [First], [running([retired(Second)], [Second])]),
    row(buttons.WildPitch, [First], [running([safe(Second)])]),
    row(buttons.PassedBall, [First], [running([safe(First)])]),
    row(buttons.Balk, [First], [running([safe(Second)])]),
    row(buttons.Pickoff, [First], [running([retired(First)], [First])]),
    row(buttons.PickoffCaughtStealing, [First], [running([retired(Second)], [Second])]),
    row(buttons.OtherAdvance, [First], [running([safe(First)])]),
  ]
  const ready = (button: typeof table[number]["situation"]["button"], onPitch = true) =>
    ({ button, onPitch, nextAtBat: true, refusal: Option.none() })
  expect(runnerButtonsAfter(table, state, event, recordedAfter(state, event), identity)).toEqual([
    ready(buttons.Steal), ready(buttons.CaughtStealing), ready(buttons.WildPitch),
    ready(buttons.PassedBall, false), ready(buttons.Balk, false), ready(buttons.Pickoff),
    ready(buttons.PickoffCaughtStealing), ready(buttons.DefensiveIndifference),
    ready(buttons.OtherAdvance, false),
  ])
  expect(offered(table, state, event, buttons.DefensiveIndifference)).toEqual([])
  expect(runnerButtonsAfter([], state, event, recordedAfter(state, event), identity).find(
    ({ button }) => button === buttons.Balk)).toEqual(ready(buttons.Balk, false))
})

it("reports the after-state reason even when the runner button was refused differently before", () => {
  const state = onFirst(2)
  const event = recorded(state)
  const table = [row(buttons.Steal, [First], [running([safe(Second)])], 2)]
  expect(refusalAt(table, state, buttons.Steal)).toEqual(Option.some(partBases))
  const after = recordedAfter(state, event)
  expect(runnerButtonsAfter(table, state, event, after, identity).find(({ button }) => button === buttons.Steal))
    .toEqual({ button: buttons.Steal, onPitch: false, nextAtBat: false, refusal: Option.some(refusal) })
})
