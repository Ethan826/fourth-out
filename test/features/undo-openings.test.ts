import { expect, it } from "@effect/vitest"
import { Array as Arr, Result, String } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import {
  EntryNotInLedger, NothingToUndo, decideCorrect, decideRecord, decideRetract,
  decideStart, decideUndo,
} from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { before, end, replacement, success } from "../support/decisions.ts"
import {
  eventsOf, fixtureGame, record, ref, setup, show, undo,
} from "../support/ledger.ts"
import { ball, strike } from "../support/plays.ts"
import { setupOf, typed } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const device = (at: string) => ref(at).device
const start = (at = "1@a") =>
  success(decideStart(device(at), fixtureGame, setupOf(boxFourSetup))).entry
const write = (
  entries: ReadonlyArray<GameEntry>, at: string, pitch: EncodedGameEvent,
  ...rest: ReadonlyArray<EncodedGameEvent>
) => success(decideRecord(entries, device(at), {
  ...replacement(pitch, ...rest), place: end,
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

it("undoes a record by a writer with an empty identifier", () => {
  const root = start()
  const entries = [root, write([root], `2@${String.empty}`, ball)]
  expect(effective(takeBack(entries, "3@/1", "2@", "2@"))).toEqual(Arr.empty())
})

it("undoes whole acts by entry identifier through an out-of-order ledger", () => {
  const root = start()
  const first = write([root], "2@a", ball)
  const second = write([root, first], "3@b", strike, ball)
  const insert = success(decideRecord([root, first, second], device("4@a"), {
    ...replacement(strike), place: before("2@a"),
  })).entry
  const entries = [second, insert, root, first]
  expect(effective(entries)).toEqual([
    ["4@a", typed(strike)], ["2@a", typed(ball)],
    ["3@b", typed(strike)], ["3@b", typed(ball)],
  ])
  const afterInsert = takeBack(entries, "5@c", "4@a", "4@a")
  expect(effective(afterInsert)).toEqual([
    ["2@a", typed(ball)], ["3@b", typed(strike)], ["3@b", typed(ball)],
  ])
  const afterPair = takeBack(afterInsert, "6@c", "5@c", "3@b")
  expect(effective(afterPair)).toEqual([["2@a", typed(ball)]])
  const afterFirst = takeBack(afterPair, "7@c", "6@c", "2@a")
  expect(effective(afterFirst)).toEqual(Arr.empty())
  expect(decideUndo(afterFirst, device("8@c")))
    .toEqual(Result.fail(new NothingToUndo()))
})

it("undoes another device's correction and restores the original ball", () => {
  const root = start()
  const entries = [root, write([root], "2@a", ball)]
  const correction = success(decideCorrect(
    entries, device("3@b"), ref("2@a"), replacement(strike),
  )).entry
  const restored = takeBack([...entries, correction], "4@a", "3@b", "3@b")
  expect(effective(restored)).toEqual([["2@a", typed(ball)]])
  expect(effective(takeBack(restored, "5@a", "4@a", "2@a")))
    .toEqual(Arr.empty())
})

it("undoes another device's scorer retraction before undoing the restored record", () => {
  const root = start()
  const entries = [root, write([root], "2@a", ball)]
  const removed = success(decideRetract(
    entries, device("3@b"), ref("2@a"),
  )).entry
  const restored = takeBack([...entries, removed], "4@a", "3@b", "3@b")
  expect(effective(restored)).toEqual([["2@a", typed(ball)]])
  expect(effective(takeBack(restored, "5@a", "4@a", "2@a")))
    .toEqual(Arr.empty())
})

it("refuses undo when the ledger holds only the setup", () => {
  expect(decideUndo([start()], device("2@c")))
    .toEqual(Result.fail(new NothingToUndo()))
})

it("restores a record by naming its undo and takes it away by undoing that retraction", () => {
  const root = start()
  const entries = [root, write([root], "2@a", ball)]
  const undone = takeBack(entries, "3@b", "2@a", "2@a")
  expect(effective(undone)).toEqual(Arr.empty())
  const named = success(decideRetract(undone, device("4@a"), ref("3@b")))
  expect(named.entry.act).toMatchObject({ target: ref("3@b") })
  const restored = [...undone, named.entry]
  expect(effective(restored)).toEqual([["2@a", typed(ball)]])
  expect(effective(takeBack(restored, "5@c", "4@a", "4@a"))).toEqual(Arr.empty())
})

it("checks an undo against its prefix when a later act is present", () => {
  expect(eventsOf([
    setup("1@a"),
    record("2@a", "1@a", "1@a", "first pitch"),
    record("3@b", "2@a", "2@a", "second pitch"),
    undo("4@a", "3@b", "3@b"),
    record("5@c", "4@a", "2@a", "later pitch"),
  ])).toEqual(["first pitch", "later pitch"])
})

it("requires the full identifier of a named entry", () => {
  const root = start("1@mac/1")
  const entries = [root, write([root], "2@mac/1", ball)]
  expect(decideRetract(entries, device("3@mac/2"), ref("2@mac/2")))
    .toEqual(Result.fail(new EntryNotInLedger({ named: ref("2@mac/2") })))
})

it("undoes the newest act when neither writer identifier contains a slash", () => {
  const entries = [start("1@mac")]
  entries.push(write(entries, "2@mac", ball))
  entries.push(write(entries, "3@phone", strike))
  expect(effective(takeBack(entries, "4@mac/1", "3@phone", "3@phone")))
    .toEqual([["2@mac", typed(ball)]])
})
