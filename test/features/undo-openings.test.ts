import { expect, it } from "@effect/vitest"
import { Array as Arr, Option, Result } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import {
  EntryNotInLedger, NothingToUndo, decideCorrect, decideRecord, decideRetract,
  decideStart, decideUndo,
} from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { UndoNotLatest } from "../../src/features/refusals.ts"
import { end, replacement, success } from "../support/decisions.ts"
import {
  eventsOf, fixtureGame, record, ref, refusalsOf, setup, show, undo,
} from "../support/ledger.ts"
import { ball, strike } from "../support/plays.ts"
import { setupOf, typed } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const device = (at: string) => ref(at).device
const start = (at = "1@mac/1") =>
  success(decideStart(device(at), fixtureGame, setupOf(boxFourSetup))).entry
const write = (
  entries: ReadonlyArray<GameEntry>, at: string, pitch: EncodedGameEvent,
) => success(decideRecord(entries, device(at), {
  ...replacement(pitch), place: end,
})).entry

const takeBack = (
  entries: ReadonlyArray<GameEntry>, at: string, parent: string, target: string,
) => {
  const { entry } = success(decideUndo(entries, device(at)))
  expect(entry).toEqual(undo(at, parent, target))
  return [...entries, entry]
}

const effective = (entries: ReadonlyArray<GameEntry>) =>
  success(foldLedger(entries)).events.map(({ ref, event }) =>
    [show(ref.entry), event])

it("undoes an empty writer's record from an opening with an empty computer part", () => {
  const root = start()
  const entries = [root, write([root], "2@", ball)]
  expect(effective(takeBack(entries, "3@/1", "2@", "2@"))).toEqual(Arr.empty())
})

it("undoes the newest computer acts across three openings and keeps the phone's act", () => {
  const entries = [start()]
  entries.push(write(entries, "2@mac/1", ball))
  entries.push(write(entries, "3@mac/1", strike))
  entries.push(write(entries, "4@phone/1", ball))
  entries.push(write(entries, "5@mac/2", strike))

  const first = takeBack(entries, "6@mac/3", "5@mac/2", "5@mac/2")
  const second = takeBack(first, "7@mac/3", "6@mac/3", "3@mac/1")
  const third = takeBack(second, "8@mac/4", "7@mac/3", "2@mac/1")
  expect(effective(third)).toEqual([["4@phone/1", typed(ball)]])
  expect(decideUndo(third, device("9@mac/4")))
    .toEqual(Result.fail(new NothingToUndo({ device: device("9@mac/4") })))
  expect(effective(takeBack(third, "9@phone/2", "8@mac/4", "4@phone/1")))
    .toEqual(Arr.empty())
})

it("undoes another opening's correction and then the restored ball", () => {
  const root = start()
  const entries = [root, write([root], "2@mac/1", ball)]
  const correction = success(decideCorrect(
    entries, device("3@mac/2"), ref("2@mac/1"), replacement(strike),
  )).entry
  const restored = takeBack([...entries, correction], "4@mac/3", "3@mac/2", "3@mac/2")
  expect(effective(restored)).toEqual([["2@mac/1", typed(ball)]])
  expect(effective(takeBack(restored, "5@mac/3", "4@mac/3", "2@mac/1")))
    .toEqual(Arr.empty())
})

it("undoes a scorer retraction across openings and allows retracting an undo by name", () => {
  const root = start()
  const entries = [root, write([root], "2@mac/1", ball)]
  const removed = success(decideRetract(
    entries, device("3@mac/1"), ref("2@mac/1"),
  )).entry
  const restored = takeBack([...entries, removed], "4@mac/2", "3@mac/1", "3@mac/1")
  expect(effective(restored)).toEqual([["2@mac/1", typed(ball)]])
  expect(effective(takeBack(restored, "5@mac/3", "4@mac/2", "2@mac/1")))
    .toEqual(Arr.empty())
  const named = success(decideRetract(restored, device("5@mac/3"), ref("4@mac/2")))
  expect(named.entry.act).toMatchObject({ target: ref("4@mac/2") })
  expect(effective([...restored, named.entry])).toEqual(Arr.empty())
})

it("refuses to undo setup from another opening", () => {
  expect(decideUndo([start()], device("2@mac/2")))
    .toEqual(Result.fail(new NothingToUndo({ device: device("2@mac/2") })))
})

it.each([
  ["2@mac2/1", "3@mac/1"], ["2@b/x", "3@a/x"],
])("keeps %s outside the undo group of %s", (writer, request) => {
  const root = start()
  const entries = [root, write([root], writer, ball)]
  expect(decideUndo(entries, device(request)))
    .toEqual(Result.fail(new NothingToUndo({ device: device(request) })))
})

it("uses the computer's latest in-force entry when checking imported undos", () => {
  const root = setup("1@mac/1")
  const first = record("2@mac/1", "1@mac/1", "1@mac/1", "first pitch")
  const second = record("3@mac/1", "2@mac/1", "2@mac/1", "second pitch")
  const entries = [root, first, second]
  expect(eventsOf([...entries, undo("4@mac/2", "3@mac/1", "3@mac/1")]))
    .toEqual(["first pitch"])
  expect(refusalsOf([...entries, undo("4@mac/2", "3@mac/1", "2@mac/1")]))
    .toEqual([new UndoNotLatest({
      entry: ref("4@mac/2"), target: ref("2@mac/1"), expected: Option.some(ref("3@mac/1")),
    })])
  const call = record("4@phone/1", "3@mac/1", "3@mac/1", "phone pitch")
  expect(refusalsOf([...entries, call, undo("5@mac/2", "4@phone/1", "4@phone/1")]))
    .toEqual([new UndoNotLatest({
      entry: ref("5@mac/2"), target: ref("4@phone/1"), expected: Option.some(ref("3@mac/1")),
    })])
  const phoneOnly = record("2@phone/1", "1@mac/1", "1@mac/1", "phone pitch")
  expect(refusalsOf([root, phoneOnly, undo("3@mac/2", "2@phone/1", "2@phone/1")]))
    .toEqual([new UndoNotLatest({
      entry: ref("3@mac/2"), target: ref("2@phone/1"), expected: Option.none(),
    })])
})

it("checks an undo before later acts by the same computer", () => {
  expect(eventsOf([
    setup("1@mac/1"),
    record("2@mac/1", "1@mac/1", "1@mac/1", "first pitch"),
    record("3@mac/1", "2@mac/1", "2@mac/1", "second pitch"),
    undo("4@mac/2", "3@mac/1", "3@mac/1"),
    record("5@mac/1", "4@mac/2", "2@mac/1", "later pitch"),
  ])).toEqual(["first pitch", "later pitch"])
})

it("requires the full identifier of a named entry", () => {
  const root = start()
  const entries = [root, write([root], "2@mac/1", ball)]
  expect(decideRetract(entries, device("3@mac/2"), ref("2@mac/2")))
    .toEqual(Result.fail(new EntryNotInLedger({ named: ref("2@mac/2") })))
})

it("undoes a legacy writer's act and leaves the other legacy writer's act", () => {
  const entries = [start("1@mac")]
  entries.push(write(entries, "2@mac", ball))
  entries.push(write(entries, "3@phone", strike))
  expect(effective(takeBack(entries, "4@mac/1", "3@phone", "2@mac")))
    .toEqual([["3@phone", typed(strike)]])
})
