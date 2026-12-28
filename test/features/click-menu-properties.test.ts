import { assert, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Option, Predicate } from "effect"
import type { Base } from "../../src/domain/bases.ts"
import { ClickEntryKind } from "../../src/domain/click-play.ts"
import { PlayButton, likelyRowAt, type LikelyEntry } from "../../src/domain/likely-results.ts"
import type { GameState } from "../../src/domain/state.ts"
import { actFor } from "../../src/features/click-act.ts"
import { buttonsAt } from "../../src/features/click-buttons.ts"
import { p, pitches } from "./click-act-fixtures.ts"
import { First, Second, Third, answersFor, buttons, f, identity, kinds, loaded } from "./click-fixtures.ts"
import { clickDraw, generateClick } from "./click-generator.ts"
import { choices, shippedTable, walkOffState } from "./click-menu-fixtures.ts"

const table = shippedTable()
const groundFielders = [f.Shortstop, f.SecondBase, f.FirstBase]
const answers = answersFor({})
const occupied = (state: GameState): ReadonlyArray<Base> =>
  [First, Second, Third].filter((base) => Option.isSome(state.bases[base]))

const entryKey = ({ batter, runners, outOrder, partBases }: LikelyEntry) => {
  const place = ({ base, retired, onError }: typeof runners[number]) => [base, retired, onError]
  return JSON.stringify([Option.map(batter, place), runners.map(place),
    outOrder.length > 1 ? outOrder : [], partBases])
}

it.effect("agrees with actFor, rejects repeats, and ranks deterministically for all buttons", () =>
  Effect.gen(function* () {
    const drawn = yield* Arbitrary.sampleEffect(clickDraw, { count: 4, seed: 503 })
    const generated = drawn.map((draw) => generateClick(buttons.Single, draw).state)
    const exactState = pitches({ outs: 1, bases: { [First]: "v6" } }, p.Ball, p.CalledStrike, p.InPlay)
    const shortCount = pitches({}, p.Ball, p.Ball, p.CalledStrike)
    const walkOff = walkOffState()
    const basesLoaded = loaded()
    const seen = new Set<string>()
    for (const state of [...generated, exactState, shortCount, walkOff, basesLoaded]) {
      const menu = buttonsAt(table, state, identity)
      expect(menu.buttons).toHaveLength(Object.values(buttons).length)
      for (const { button, refusal } of menu.buttons) {
        const empty = choices(table, state, button)
        if (Option.isSome(refusal)) {
          seen.add("refused button")
          expect(empty).toEqual([])
        }
        const fielders = state === exactState && button === buttons.Ground ? groundFielders : []
        const offered = choices(table, state, button, fielders)
        const keys = offered.map(({ entry }) => entryKey(entry))
        expect(new Set(keys).size).toBe(keys.length)
        expect(choices(table, state, button, fielders)).toEqual(offered)
        for (const { entry, act } of offered) {
          expect(act).toEqual(actFor(state, { button, fielders }, entry, answers, identity))
          expect(Predicate.isTagged(act, kinds.Refused)).toBe(false)
          expect(Predicate.isTagged(act, kinds.Misfit)).toBe(false)
          if (Predicate.isTagged(act, kinds.Missing)) seen.add("missing fact")
          if (Predicate.isTagged(act, kinds.ShortCount)) seen.add("short-count offer")
        }
        if (state === exactState && button === buttons.Ground) {
          const exact = likelyRowAt(table, { button, bases: occupied(state), outs: 1, fielders })
          assert(Option.isSome(exact))
          expect(keys[0]).toBe(entryKey(exact.value.entries[0]))
          seen.add("exact row")
        }
        if (state === basesLoaded && button === buttons.Steal) {
          expect(likelyRowAt(table, { button, bases: occupied(state), outs: 0, fielders })).toEqual(Option.none())
          expect(offered).toEqual([])
          expect(refusal).toEqual(Option.none())
          seen.add("missing row")
        }
        if (state === walkOff && button === buttons.Single && droppedUncounted(state, keys)) {
          seen.add("uncounted run dropped")
        }
      }
    }
    expect(seen).toEqual(new Set([
      "refused button", "exact row", "missing row", "missing fact", "uncounted run dropped", "short-count offer",
    ]))
  }))

const droppedUncounted = (state: GameState, keys: ReadonlyArray<string>) => {
  const click = { button: PlayButton.enums.Single, fielders: [] }
  const row = likelyRowAt(table, { ...click, bases: occupied(state), outs: 0 })
  assert(Option.isSome(row))
  return row.value.entries.some((entry) => {
    const original = actFor(state, click, { ...entry, _tag: ClickEntryKind.enums.Table }, answers, identity)
    return (Predicate.isTagged(original, kinds.Ready) || Predicate.isTagged(original, kinds.Missing)) &&
      original.uncounted.length > 0 && !keys.includes(entryKey(entry))
  })
}
