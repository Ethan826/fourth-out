import { expect, it } from "@effect/vitest"
import { RunnerPlayTiming } from "../../src/domain/plays.ts"
import { reachedAt } from "../../src/features/places.ts"
import { actFor } from "../../src/features/click-act.ts"
import { OutcomeConflictsWithAward } from "../../src/features/step.ts"
import { credit, home, out, reached, runnerPlay, type EncodedPart } from "../support/encoded.ts"
import {
  balk, ball, caughtStealing, comment, indifference, otherAdvance, passedBall, pickoff,
  pickoffCaughtStealing, stolenBase, throwTo, wildPitch,
} from "../support/plays.ts"
import { at, after } from "../support/step.ts"
import { expectAct } from "./click-act-fixtures.ts"
import {
  First, H, Second, Third, answersFor, buttons, click, errorCredit, expectEvent,
  f, facts, firstAndThird, identity, kinds, onFirst, retired, running, safe,
} from "./click-fixtures.ts"

const timing = RunnerPlayTiming.enums
const noClicks = [f.CenterField, f.RightField]
const answers = { byOrigin: { [First]: { outFielders: [f.Catcher, f.Shortstop] } } }
const pickoffAnswers = { byOrigin: { [First]: { outFielders: [f.Pitcher, f.FirstBase] } } }
const pickoffStealingAnswers = {
  byOrigin: { [First]: { outFielders: [f.Pitcher, f.Shortstop] } },
}
const advance = { [First]: reached(Second) }
const runnerCases = [
  { button: buttons.Steal, part: stolenBase(Second), entry: running([safe(Second)], [Second]) },
  { button: buttons.CaughtStealing, part: caughtStealing(Second),
    entry: running([retired(Second)], [Second]), answers },
  { button: buttons.Pickoff, part: pickoff(First),
    entry: running([retired(First)], [First]), answers: pickoffAnswers, between: true },
  { button: buttons.PickoffCaughtStealing, part: pickoffCaughtStealing(Second),
    entry: running([retired(Second)], [Second]), answers: pickoffStealingAnswers, between: true },
  { button: buttons.Balk, part: balk, entry: running([safe(Second)]), between: true },
  { button: buttons.WildPitch, part: wildPitch, entry: running([safe(Second)]), runners: advance },
  { button: buttons.PassedBall, part: passedBall, entry: running([safe(Second)]), runners: advance },
  { button: buttons.DefensiveIndifference, part: indifference,
    entry: running([safe(Second)]), runners: advance },
  { button: buttons.OtherAdvance, part: otherAdvance,
    entry: running([safe(Second)]), runners: advance },
]

it.each(runnerCases)("builds $button with its exact part, with and without a pitch", (item) => {
  const initial = onFirst()
  const pitched = after(initial, at("3@A#0", ball))
  const expected = (when: RunnerPlayTiming) => runnerPlay([item.part], when, item.runners)
  expectEvent(initial, click(initial, item.button, noClicks, item.entry, item.answers),
    expected(timing.BetweenPitches))
  expectEvent(pitched, click(pitched, item.button, noClicks, item.entry, item.answers),
    expected(item.between ? timing.BetweenPitches : timing.OnPitch))
})

it.each(runnerCases)("adds no pitch after one ball for $button", (item) => {
  const state = after(onFirst(), at("3@A#0", ball))
  const click = { button: item.button, fielders: noClicks }
  const when = item.between ? timing.BetweenPitches : timing.OnPitch
  const expected = runnerPlay([item.part], when, item.runners)
  expectAct(state,
    actFor(state, click, item.entry, answersFor(item.answers ?? {}), identity),
    expected)
})

it("preserves the entry order of both steal targets", () => {
  const state = firstAndThird()
  const entry = running([safe(Second), safe(H)], [H, Second])
  expectEvent(state, click(state, buttons.Steal, noClicks, entry),
    runnerPlay([stolenBase(H), stolenBase(Second)], timing.BetweenPitches), [Third])
})

it("puts the caught stealing's requested out directly on its part", () => {
  const state = onFirst()
  const entry = running([retired(Second)], [Second])
  expect(click(state, buttons.CaughtStealing, noClicks, entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [],
  })
  expectEvent(state, click(state, buttons.CaughtStealing, noClicks, entry, answers),
    runnerPlay([caughtStealing(Second)], timing.BetweenPitches))
})

it.each([
  { button: buttons.CaughtStealing, part: caughtStealing(Second), base: Second },
  { button: buttons.Pickoff, part: pickoff(First), base: First },
])("can leave the runner safe on an error on $button", ({ button, part, base }) => {
  const state = onFirst()
  const entry = running([safe(Second, true)], [base])
  const error = { byOrigin: { [First]: { errorFielders: [f.Catcher, f.Shortstop] } } }
  expect(click(state, button, noClicks, entry)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Error, origin: First }], uncounted: [],
  })
  const blank: EncodedPart = { ...part, fielders: [] }
  expectEvent(state, click(state, button, noClicks, entry, error),
    runnerPlay([blank], timing.BetweenPitches, {
      [First]: { ...reached(Second), credits: [errorCredit(f.Shortstop, f.Catcher)] },
    }))
})

it("states a balk's extra base on an error and refuses that base without it", () => {
  const state = onFirst()
  const error = { byOrigin: { [First]: { errorFielders: [f.Pitcher] } } }
  expectEvent(state, click(state, buttons.Balk, noClicks, running([safe(Third, true)]), error),
    runnerPlay([balk], timing.BetweenPitches,
      { [First]: { ...reached(Third), credits: [errorCredit(f.Pitcher)] } }))
  expect(click(state, buttons.Balk, noClicks, running([safe(Third)]), error)).toEqual({
    _tag: kinds.Refused,
    refusal: new OutcomeConflictsWithAward({ event: identity.ref,
      origin: First, stated: reachedAt(Third), awarded: reachedAt(Second) }),
  })
})

it("keeps a non-implied out in its own runner outcome", () => {
  const state = firstAndThird(2)
  const entry = running([retired(Third), safe(H)], [H])
  expectEvent(state, click(state, buttons.Steal, noClicks, entry, answers),
    runnerPlay([stolenBase(H)], timing.BetweenPitches, {
      [First]: out(Third, { order: 2, credits: [credit(f.Catcher, f.Shortstop)] }),
      [Third]: home(1),
    }), [Third])
})

it("a throw clears the pitch flag and a comment preserves it", () => {
  const pitched = after(onFirst(), at("3@A#0", ball))
  const thrown = after(pitched, at("4@A#0", throwTo(First)))
  const noted = after(pitched, at("4@A#0", comment("runner going")))
  const entry = running([safe(Second)], [Second])
  expectEvent(thrown, click(thrown, buttons.Steal, noClicks, entry),
    runnerPlay([stolenBase(Second)], timing.BetweenPitches))
  expectEvent(noted, click(noted, buttons.Steal, noClicks, entry),
    runnerPlay([stolenBase(Second)], timing.OnPitch))
})
