import { assert, expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { onTestFinished, vi } from "vitest"
import { Team } from "../../src/domain/game.ts"
import { TooManyOuts } from "../../src/features/inconsistencies.ts"
import * as rules from "../../src/features/step.ts"
import { applied, at, seeded } from "../support/step.ts"
import { First, H, Second, Third, batting, buttons, expectedBatter, f, facts, firstAndThird, identity, kinds,
  onFirst, results, retired, running, safe } from "./click-fixtures.ts"
import { act } from "./click-act-fixtures.ts"
import { choices, expectsFirstEntry, row, walkOffState } from "./click-menu-fixtures.ts"

it("drops a step refusal and an entry misfit before offering the remaining choice", () => {
  const state = onFirst()
  const refused = batting(safe(First), [safe(First)])
  const misfit = running([safe(Second)])
  const valid = batting(safe(First), [safe(Second)])
  const table = [row(buttons.Single, [First], [refused, misfit, valid])]
  expect(choices(table, state, buttons.Single).map(({ entry }) => entry)).toEqual([valid])
})

it("drops a walk-off crossing that would not count", () => {
  const state = walkOffState()
  const twoCross = batting(safe(First), [safe(H), safe(H)])
  const winningRun = batting(safe(First), [safe(Third), safe(H)])
  const table = [row(buttons.Single, [Second, Third], [twoCross, winningRun])]
  expect(choices(table, state, buttons.Single).map(({ entry }) => entry)).toEqual([winningRun])
})

it("drops a third-out force crossing whether the out's fielders are known or missing", () => {
  const state = firstAndThird(2)
  const force = batting(safe(First), [retired(Second), safe(H)])
  const tag = batting(safe(First), [retired(Third), safe(H)])
  const table = [row(buttons.Single, [First, Third], [force, tag], 2)]
  for (const fielders of [[f.RightField, f.SecondBase], [f.RightField]]) {
    const offered = choices(table, state, buttons.Single, fielders)
    expect(offered.map(({ entry }) => entry)).toEqual([tag])
  }
  expect(expectsFirstEntry(choices(table, state, buttons.Single, [f.RightField])).act)
    .toEqual({ _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [] })
})

it("keeps a usual ground-rule double with one counted crossing and one uncounted crossing", () => {
  const state = walkOffState()
  const offered = choices([], state, buttons.GroundRuleDouble)
  const entry = batting(safe(Second), [safe(H), safe(H)])
  expect(offered).toEqual([{ entry, act: act(state, buttons.GroundRuleDouble, entry) }])
  const { act: decision } = expectsFirstEntry(offered)
  assert(Predicate.isTagged(decision, kinds.Ready))
  expect(decision.uncounted).toEqual([Second])
  expect(decision.events).toHaveLength(1)
  const [event] = decision.events
  expect(event).toEqual({ ...at("18@A#2 (21@A)", expectedBatter(state, results.GroundRuleDouble, {})), ...identity })
  const scored = applied(state, event)
  expect(scored.after.score[Team.enums.HomeTeam]).toBe(1)
})

it("offers only the first accepted empty-base entry, with Error keeping all accepted entries", () => {
  const state = seeded({})
  const single = batting(safe(First))
  const inStretch = batting(retired(Second))
  const ground = batting(retired(First))
  const misfit = running([])
  const table = [row(buttons.Single, [], [misfit, single, inStretch]),
    row(buttons.Ground, [], [ground, inStretch]), row(buttons.Error, [], [single, inStretch])]
  expect(choices(table, state, buttons.Single, [f.RightField]).map(({ entry }) => entry)).toEqual([single])
  expect(choices(table, state, buttons.Ground, [f.Shortstop]).map(({ entry }) => entry)).toEqual([ground])
  expect(choices(table, state, buttons.Error, [f.Shortstop]).map(({ entry }) => entry)).toEqual([single, inStretch])
})

it("drops a step refusal before taking the first empty-base choice", () => {
  const state = seeded({})
  const stretch = batting(retired(Second))
  const single = batting(safe(First))
  const table = [row(buttons.Single, [], [stretch, single])]
  // With empty bases, a fitted single can have at most one out. Supply a
  // refusal so the test can exercise the ordering of the filter and cut.
  const step = vi.spyOn(rules, "step").mockImplementationOnce(() =>
    Result.fail(new TooManyOuts({ event: identity.ref, outs: 4 })))
  onTestFinished(() => { step.mockRestore() })
  expect(choices(table, state, buttons.Single, [f.RightField])
    .map(({ entry }) => entry)).toEqual([single])
})
