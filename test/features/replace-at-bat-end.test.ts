import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import { decideCorrect } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { AtBatLeftUnfinished, replaceAtBatEnd } from "../../src/features/replace-at-bat-end.ts"
import { AssertedBatterMismatch } from "../../src/features/step.ts"
import { A, replacement, success } from "../support/decisions.ts"
import { historyOf, countedEntries, move, root, correct, raw } from "../support/batter-moves.ts"
import { correctEntry } from "../support/encoded.ts"
import { markedStrikeout } from "../support/divergence.ts"
import { ref } from "../support/ledger.ts"
import { ball, strike, between, caughtStealing, comment, out, play, strikeout } from "../support/plays.ts"
import { eventRef, playerId } from "../support/step.ts"

const kinds = BatterResult.enums
const k1 = strikeout("d1")
const k2 = strikeout("d2")
const k3 = strikeout("d3")
const k4 = strikeout("d4")
const homeStrikeout = strikeout("bumba001")
const safe = play(kinds.IntentionalWalkSignaled, "d3")
const caught = between([caughtStealing(Base.enums.Second)])
const single = play(kinds.Single, "d1")

it.each([
  ["no completing play", replacement(ball)],
  ["two completing plays", replacement(k1, k2)],
  ["pitch after the result", replacement(k1, ball)],
] as const)("refuses %s before requesting the iterator", (_, { events }) => {
  const unread = countedEntries([root])
  const named = ref("90@B")
  expect(replaceAtBatEnd(unread, A, named, events))
    .toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
  expect(unread.reads()).toBe(0)
})

it("reads the ledger before refusing a lone dropped foul fly", () => {
  const ledger = countedEntries(historyOf(k1))
  const named = ref("2@A")
  const events = replacement(play(kinds.FoulFlyError, "d1")).events
  expect(replaceAtBatEnd(ledger, A, named, events))
    .toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
  expect(ledger.reads()).toBe(1)
})

it.each([
  ["on a dropped foul fly", play(kinds.FoulFlyError, "d4", {
    runners: { [Base.enums.First]: out(Base.enums.Second) },
  })],
  ["caught stealing", caught],
] as const)("refuses a third out %s before the final play", (_, first) => {
  const entries = historyOf(single, k2, k3, k4)
  const named = ref("5@A")
  const content = replacement(first, homeStrikeout)
  expect(success(decideCorrect(entries, A, named, content)).entry)
    .toEqual(raw(correctEntry("6@A", "5@A", "5@A", first, homeStrikeout)))
  expect(replaceAtBatEnd(entries, A, named, content.events))
    .toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
})

it.each([
  ["additional pitches and a changed result", historyOf(k1), "2@A", "2@A", "3@A",
    replacement(ball, ball, ball, ball, play(kinds.Walk, "d1"))],
  ["dropped foul before a result", historyOf(k1), "2@A", "2@A", "3@A",
    replacement(play(kinds.FoulFlyError, "d1"), k1)],
  ["second out on the bases", historyOf(single, k2, k3), "4@A", "4@A", "5@A",
    replacement(caught, k3)],
  ["result alone", historyOf(k1), "2@A", "2@A", "3@A", replacement(single)],
  ["comment after the result", historyOf(k1), "2@A", "2@A", "3@A",
    replacement(k1, comment("late"))],
] as const)("accepts %s with the exact correction", (_, entries, at, head, next, content) => {
  expect(success(replaceAtBatEnd(entries, A, ref(at), content.events)).entry).toEqual({
    id: ref(next), parents: [ref(head)],
    act: { _tag: EntryKind.enums.Correct, target: ref(at), replacement: content },
  })
})

it("uses the current version when an older correction was named", () => {
  const original = historyOf(k1)
  const first = [...original, correct(original, "2@A", k1).entry]
  const entries = [...first, correct(first, "3@A", k1).entry]
  const result = success(replaceAtBatEnd(entries, A, ref("3@A"), replacement(single).events))
  expect(result.entry).toEqual(raw(correctEntry("5@A", "4@A", "4@A", single)))
})

it("can replace a third-out strikeout with a safe batter and identify the moved pitches", () => {
  const entries = historyOf(k1, k2, k3, ball, strike)
  const result = success(replaceAtBatEnd(entries, A, ref("4@A"), replacement(safe).events))
  expect(result.entry).toEqual(raw(correctEntry("7@A", "6@A", "4@A", safe)))
  expect(movedBy(entries, result)).toEqual(Result.succeed([
    move("5@A#0", "bumba001", "d4"), move("6@A#0", "bumba001", "d4"),
  ]))
})

it("can end the half on the last event even if a later play is refused", () => {
  const entries = historyOf(k1, k2, safe, ball, markedStrikeout("d4"))
  const result = success(replaceAtBatEnd(entries, A, ref("4@A"), replacement(k3).events))
  expect(result.entry).toEqual(raw(correctEntry("7@A", "6@A", "4@A", k3)))
  const event = eventRef("6@A#0")
  expect(result.replay).toMatchObject({ rows: [
    ...Array.from({ length: 4 }, () => ({ _tag: ReplayOutcome.enums.Applied })),
    { _tag: ReplayOutcome.enums.Refused, event, inconsistency: new AssertedBatterMismatch({
      event, stated: playerId("d4"), expected: playerId("bumba001"),
    }) },
  ] })
  expect(movedBy(entries, result)).toEqual(Result.succeed([move("5@A#0", "d4", "bumba001")]))
})

it.each(Object.values(BatterResult.enums))("reads the ledger for a %s candidate", (result) => {
  const isDropped = result === kinds.FoulFlyError
  const named = ref(isDropped ? "2@A" : "90@B")
  const entries = countedEntries(isDropped ? historyOf(k1) : [root])
  const attempt = replaceAtBatEnd(entries, A, named, replacement(play(result, "d1")).events)
  if (result === kinds.FoulFlyError) {
    expect(attempt).toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
    expect(entries.reads()).toBe(1)
  } else {
    expect(entries.reads()).toBe(1)
  }
})
