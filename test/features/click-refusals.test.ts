import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { RunnersOnOneBase } from "../../src/features/step.ts"
import { seeded } from "../support/step.ts"
import {
  B, First, H, Second, Third, batting, buttons, click, facts, identity, kinds,
  loaded, manual, onFirst, retired, running, safe,
} from "./click-fixtures.ts"

const misfit = ClickMisfit.enums
const single = batting(safe(First), [safe(Second)])
const doublePlay = batting(retired(First), [retired(Second)], [First, B])

it.each([
  { button: buttons.Single, entry: running([safe(Second)]), reason: misfit.BatterPlace },
  { button: buttons.Steal, entry: single, reason: misfit.BatterPlace },
  { button: buttons.Single, entry: batting(safe(First)), reason: misfit.RunnerPlaces },
  { button: buttons.Single, entry: batting(safe(First), [safe(Second), safe(Third)]),
    reason: misfit.RunnerPlaces },
  { button: buttons.WildPitch, entry: { ...running([safe(Second)]), partBases: Option.none() },
    reason: misfit.PartBases },
  { button: buttons.Single, entry: { ...single, partBases: Option.some([]) }, reason: misfit.PartBases },
  { button: buttons.Steal, entry: running([safe(Second)]), reason: misfit.PartBases },
  { button: buttons.CaughtStealing, entry: running([retired(First)], [First]), reason: misfit.PartBases },
  { button: buttons.Pickoff, entry: running([retired(First)], [H]), reason: misfit.PartBases },
  { button: buttons.Steal, entry: running([safe(Second)], [Second, Second]), reason: misfit.PartBases },
  { button: buttons.Balk, entry: running([safe(Second)], [Second]), reason: misfit.PartBases },
  { button: buttons.Error, entry: batting(safe(First, true), [safe(Second)]), reason: misfit.MainError },
  { button: buttons.Ground, entry: { ...doublePlay, outOrder: [First, First] }, reason: misfit.RepeatedOut },
  { button: buttons.Ground, entry: { ...doublePlay, outOrder: [Second, B] }, reason: misfit.UnknownOut },
  { button: buttons.Ground, entry: { ...single, outOrder: [B] }, reason: misfit.UnknownOut },
  { button: buttons.Ground, entry: manual(doublePlay, [B]), reason: misfit.MissingOut },
])("returns $reason for malformed $button entry", ({ button, entry, reason }) => {
  expect(click(onFirst(), button, [], entry)).toEqual({ _tag: kinds.Misfit, reason })
})

it("returns the step's refusal before asking about a missing out", () => {
  const state = seeded({ bases: { [First]: "v6", [Second]: "v7" } })
  const illegal = batting(safe(First), [safe(First), retired(Third)])
  const legal = batting(safe(First), [safe(Second), retired(Third)])
  expect(click(state, buttons.Single, [], illegal)).toEqual({
    _tag: kinds.Refused,
    refusal: new RunnersOnOneBase({ event: identity.ref, base: First, origins: [B, First] }),
  })
  expect(click(state, buttons.Single, [], legal)).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: Second }], uncounted: [],
  })
})

it("asks all facts in order, and takes an empty fielding answer as unanswered", () => {
  const entry = batting(retired(Second), [retired(Third, true), safe(Second, true), safe(H, true)])
  expect(click(loaded(), buttons.Error, [], entry,
    { byOrigin: { [First]: { outFielders: [], errorFielders: [] } } })).toEqual({
    _tag: kinds.Missing, uncounted: [], facts: [
      { _tag: facts.MainError }, { _tag: facts.Out, origin: B },
      { _tag: facts.Out, origin: First }, { _tag: facts.Error, origin: First },
      { _tag: facts.Error, origin: Second }, { _tag: facts.Error, origin: Third },
    ],
  })
})
