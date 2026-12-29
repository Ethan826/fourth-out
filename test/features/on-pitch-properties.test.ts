import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { DestinationKind } from "../../src/domain/bases.ts"
import type { LikelyPlace } from "../../src/domain/likely-results.ts"
import type { RunnerButton } from "../../src/domain/on-pitch.ts"
import type { ResolvedDestination } from "../../src/domain/resolution.ts"
import type { GameState } from "../../src/domain/state.ts"
import { buttonsAt } from "../../src/features/click-buttons.ts"
import { runnerButtonsAfter } from "../../src/features/runner-buttons-after.ts"
import { applied, seeded } from "../support/step.ts"
import { B, First, H, Second, Third, buttons, f, identity, kinds, results } from "./click-fixtures.ts"
import { baseSets, shippedTable } from "./click-menu-fixtures.ts"
import { join, offered, recorded, recordedAfter } from "./on-pitch-fixtures.ts"

const allRunnerButtons: ReadonlyArray<RunnerButton> = [
  buttons.Steal, buttons.CaughtStealing, buttons.WildPitch, buttons.PassedBall, buttons.Balk,
  buttons.Pickoff, buttons.PickoffCaughtStealing, buttons.DefensiveIndifference, buttons.OtherAdvance,
]
const withChoices = allRunnerButtons.filter((button) => button !== buttons.Balk)
const players = { [First]: "v6", [Second]: "v7", [Third]: "v8" }
const resultCases = [results.Strikeout, results.Walk, results.IntentionalWalk]
const destination = DestinationKind.enums

const place = (end: ResolvedDestination): Pick<LikelyPlace, "base" | "retired"> => {
  if (Predicate.isTagged(end, destination.Out)) return { base: end.at, retired: true }
  if (Predicate.isTagged(end, destination.Home)) return { base: H, retired: false }
  return { base: end.base, retired: false }
}

const scoringFacts = (state: GameState) => ({
  status: state.status, inning: state.inning, half: state.half, outs: state.outs,
  score: state.score, due: state.due,
  players: [First, Second, Third].map((base) => Option.map(state.bases[base], (each) => each.player)),
})

it.each(resultCases)("steps the shipped choices and checks readiness for %s", (result) => {
  const table = shippedTable()
  const seen = new Set<RunnerButton>()
  for (const bases of baseSets) {
    for (const outs of [0, 1, 2]) {
      const state = seeded({ outs, bases: Object.fromEntries(bases.map((base) => [base, players[base]])) })
      const event = recorded(state, result)
      const after = recordedAfter(state, event)
      const statuses = runnerButtonsAfter(table, state, event, after, identity)
      const next = buttonsAt(table, after, identity).buttons
      expect(statuses.map(({ button }) => button)).toEqual(allRunnerButtons)
      for (const status of statuses) {
        const { button } = status
        const list = offered(table, state, event, button)
        if (list.length > 0) seen.add(button)
        expect(list).toEqual(offered(table, state, event, button))
        const hasRow = table.some(({ situation }) => situation.button === button &&
          situation.outs === outs && situation.bases.length === bases.length &&
          situation.bases.every((base, index) => base === bases[index]) && situation.fielders.length === 0)
        expect(status.onPitch).toBe(button !== buttons.Balk &&
          (list.length > 0 || (bases.length > 0 && !hasRow)))
        const nextStatus = next.find((each) => each.button === button)
        assert(nextStatus !== undefined)
        const nextRefusal = nextStatus.refusal
        expect(status.nextAtBat).toBe(Option.isNone(nextRefusal))
        expect(status.refusal).toEqual(status.onPitch ? Option.none() : nextRefusal)
        for (const { entry, act } of list) {
          expect(join(state, event, button, entry)).toEqual(act)
          expect(Predicate.isTagged(act, kinds.Ready) || Predicate.isTagged(act, kinds.Missing)).toBe(true)
          assert(Predicate.isTagged(act, kinds.Ready) || Predicate.isTagged(act, kinds.Missing))
          expect(act.uncounted).toEqual([])
          const answered = Predicate.isTagged(act, kinds.Missing)
            ? join(state, event, button, entry, {
              byOrigin: Object.fromEntries(act.facts.flatMap((fact) =>
                "origin" in fact ? [[fact.origin, { outFielders: [f.Pitcher], errorFielders: [f.Pitcher] }]] : [])),
            }) : act
          assert(Predicate.isTagged(answered, kinds.Ready))
          const checked = applied(state, answered.play)
          expect(scoringFacts(checked.after)).not.toEqual(scoringFacts(after))
          assert(Option.isSome(checked.resolution))
          const { outcomes } = checked.resolution.value.play
          const expected = [Option.getOrUndefined(entry.batter), ...entry.runners]
          for (const [index, origin] of [B, ...bases].entries()) {
            const outcome = outcomes[origin]
            assert(Option.isSome(outcome))
            expect(place(outcome.value.destination)).toEqual(expect.objectContaining({
              base: expected[index]?.base, retired: expected[index]?.retired,
            }))
          }
        }
      }
    }
  }
  expect(allRunnerButtons.filter((button) => seen.has(button))).toEqual(withChoices)
})
