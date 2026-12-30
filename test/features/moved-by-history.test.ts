import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import { decideRecord, decideUndo } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { A, B, before, end, replacement, success } from "../support/decisions.ts"
import { continued } from "../support/divergence.ts"
import { recordEntry, setupEntry } from "../support/encoded.ts"
import { ball, between, caughtStealing, comment, play, strike, strikeout } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"
import {
  correct, countedEntries, historyOf, kinds, move, raw, record, retract, root,
} from "../support/batter-moves.ts"

const signal = play(BatterResult.enums.IntentionalWalkSignaled, "d1")
const caught = between([caughtStealing(Base.enums.Second)])
const k1 = strikeout("d1")
const k2 = strikeout("d2")
const k3 = strikeout("d3")

it("retracts an older pitch and strikeout through a shuffled iterator once", () => {
  const first = record([root], strike, strike, strike, k1).entry
  const second = record([root, first], ball, strike).entry
  const entries = countedEntries([second, first, root, second])
  const decision = retract([root, first, second], "2@A")
  expect(movedBy(entries, decision)).toEqual(Result.succeed([
    move("3@A#0", "d2", "d1"), move("3@A#1", "d2", "d1"),
  ]))
  expect(entries.reads()).toBe(1)
})

it("reports the other device's pitch only when the strikeout is undone", () => {
  const entries = historyOf(comment("first note"), comment("second note"))
  const other = success(decideRecord(entries, B, { place: end, ...replacement(strike) }))
  const posted = [...entries, other.entry]
  const ended = [...posted, correct(posted, "2@A", k1).entry]
  const shared = [...ended, record(ended, ball).entry]
  const undoPitch = success(decideUndo(shared, root.id.device))
  expect(movedBy(shared, undoPitch)).toEqual(Result.succeed([]))
  const after = [...shared, undoPitch.entry]
  expect(movedBy(after, success(decideUndo(after, root.id.device))))
    .toEqual(Result.succeed([move("4@B#0", "d2", "d1")]))
})

it("takes back the third out and assigns both pitches to the side still up", () => {
  const entries = historyOf(k1, k2, k3, ball, strike)
  expect(movedBy(entries, retract(entries, "4@A"))).toEqual(Result.succeed([
    move("5@A#0", "bumba001", "d3"), move("6@A#0", "bumba001", "d3"),
  ]))
})

it("finds the last batter across a cut and leaves the marked version out", () => {
  const first = record([root], strike, strike, strike, k1).entry
  const later = raw(recordEntry("3@A", "2@A", "2@A", ball))
  const last = raw(recordEntry("4@A", "3@A", "3@A", ball, strike))
  const entries = [root, first, later, last]
  const cut = correct(entries, "2@A", strike, strike, strike)
  expect(movedBy(entries, cut)).toEqual(Result.succeed([]))
  expect(cut.replay).toMatchObject({ rows: [
    { _tag: ReplayOutcome.enums.Applied }, { _tag: ReplayOutcome.enums.Applied },
    { _tag: ReplayOutcome.enums.Applied },
    { _tag: ReplayOutcome.enums.Refused, event: eventRef("3@A#0") },
    { _tag: ReplayOutcome.enums.AfterError, event: eventRef("4@A#0") },
    { _tag: ReplayOutcome.enums.AfterError, event: eventRef("4@A#1") },
  ] })
  const after = [...entries, cut.entry]
  const marked = correct(after, "3@A", continued("B", 0, 2))
  expect(movedBy(after, marked)).toEqual(Result.succeed([
    move("4@A#0", "d2", "d1"), move("4@A#1", "d2", "d1"),
  ]))
  expect(movedBy(after, success(decideUndo(after, root.id.device))))
    .toEqual(Result.succeed([]))
})

it.each([
  ["1@A", "2@A", "3@A", "4@A"],
  ["7@A", "40@A", "90@A", "91@A"],
] as const)("uses each pitch's own last known prefix from root %s", (setup, result, p1, p2) => {
  const entries = [raw(setupEntry(setup, boxFourSetup)),
    raw(recordEntry(result, setup, setup, k1)), raw(recordEntry(p1, result, result, ball)),
    raw(recordEntry(p2, p1, p1, strike))]
  const hide = retract(entries, p1).entry
  const hidden = [...entries, hide]
  const takeBack = retract(hidden, result)
  expect(movedBy(hidden, takeBack)).toEqual(Result.succeed([move(`${p2}#0`, "d2", "d1")]))
  const shifted = [...hidden, takeBack.entry]
  const restore = retract(shifted, `${String(hide.id.counter)}@A`)
  expect(movedBy(shifted, restore)).toEqual(Result.succeed([move(`${p1}#0`, "d2", "d1")]))
  const restored = [...shifted, restore.entry]
  expect(movedBy(restored, retract(restored, `${String(takeBack.entry.id.counter)}@A`)))
    .toEqual(Result.succeed([move(`${p1}#0`, "d1", "d2"), move(`${p2}#0`, "d1", "d2")]))
})

it("gives a restored old pitch version its own historical batter", () => {
  const initial = historyOf(k1, ball)
  const changed = [...initial, correct(initial, "3@A", strike).entry]
  const moved = [...changed, retract(changed, "2@A").entry]
  expect(movedBy(moved, retract(moved, "4@A")))
    .toEqual(Result.succeed([move("3@A#0", "d2", "d1")]))
})

it("distinguishes items and reads the batter before a runner's third out", () => {
  const prefix = historyOf(signal, k2, k3)
  const entries = [...prefix, record(prefix, caught, ball).entry]
  expect(movedBy(entries, retract(entries, "4@A"))).toEqual(Result.succeed([
    move("5@A#0", "d4", "d3", kinds.RunnerPlay), move("5@A#1", "bumba001", "d3"),
  ]))
  expect(movedBy(entries, correct(entries, "5@A", ball, strike)))
    .toEqual(Result.succeed([]))
})

it("assigns a moved third-out runner play to the batter before the play", () => {
  const entries = historyOf(signal, k2, caught, ball)
  const inserted = success(decideRecord(entries, A, {
    place: before("4@A"), ...replacement(k3),
  }))
  expect(inserted.replay).toMatchObject({ rows: [
    ...Array.from({ length: 3 }, () => ({ _tag: ReplayOutcome.enums.Applied })),
    { _tag: ReplayOutcome.enums.Applied, event: eventRef("4@A#0"),
      before: { plateAppearance: { batter: "d4" } },
      after: { plateAppearance: { batter: "bumba001" } } },
    { _tag: ReplayOutcome.enums.Applied, event: eventRef("5@A#0") },
  ] })
  expect(movedBy(entries, inserted)).toEqual(Result.succeed([
    move("4@A#0", "d3", "d4", kinds.RunnerPlay), move("5@A#0", "d3", "bumba001"),
  ]))
})
