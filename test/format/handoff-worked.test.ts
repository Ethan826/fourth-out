import { expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { EntryKind } from "../../src/domain/ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { PlayerId } from "../../src/domain/players.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { decideRecord, decideRetract } from "../../src/features/decide.ts"
import { foldLedger, Fork, MultipleParents } from "../../src/features/fold.ts"
import { AssertedBatterMismatch } from "../../src/features/inconsistencies.ts"
import { receive } from "../../src/features/receive.ts"
import { currentState, replay } from "../../src/features/replay.ts"
import { B, end, replayOf, success } from "../support/decisions.ts"
import { batterPlay, pitch, recordEntry } from "../support/encoded.ts"
import { handoff, handoffText, readEntry } from "../support/handoff.ts"
import { ref } from "../support/ledger.ts"
import { ball } from "../support/plays.ts"
import { eventRef, view } from "../support/step.ts"
import { expectWorkedReplay, writeWorked } from "../support/worked-decisions.ts"
import { prefix } from "../support/worked/section-13-1.ts"
import { foulOnB, handedOff, onDeviceA } from
  "../support/worked/section-13-3.ts"
import { onPrefixY } from "../support/worked/section-13-9.ts"
import { onDeviceA as twoBatters, afterRetraction } from
  "../support/worked/section-13-11.ts"

const writeOnB = (
  entries: ReturnType<typeof handoff>,
  encoded: Parameters<typeof readEntry>[0],
): ReturnType<typeof handoff> => {
  const expected = readEntry(encoded)
  const { act } = expected
  if (!Predicate.isTagged(act, EntryKind.enums.Record)) {
    return expect.unreachable("expected a record fixture")
  }
  const written = success(decideRecord(entries, B, {
    place: end, events: act.events,
  }))
  expect(written.entry).toEqual(expected)
  return [...entries, written.entry]
}

it("13.3 sends the paused count and receives the completed appearance", () => {
  const local = writeWorked(onDeviceA, {}, true)
  const paused = success(receive([], handoff(local)))
  expect(paused.entries).toEqual(onDeviceA.map(readEntry))
  expectWorkedReplay(onDeviceA, replay(paused))
  expect(view(success(currentState(replay(paused)))).count).toBe("2-1")

  const withFoul = writeOnB(handoff(paused.entries), foulOnB)
  expectWorkedReplay(handedOff.slice(0, 6), replayOf(withFoul))
  const single = handedOff.at(-1)
  if (!single) return expect.unreachable("missing single")
  const continued = writeOnB(withFoul, single)
  const returned = success(receive(local, handoff(continued)))
  expect(returned.entries).toEqual(handedOff.map(readEntry))
  expectWorkedReplay(handedOff, replay(returned))
})

it("13.9 preserves P and Q's different run timing", () => {
  const ledgers = [onPrefixY.P, onPrefixY.Q].map(writeThroughText)
  const scores = ledgers.map((entries) =>
    view(success(currentState(replayOf(entries)))).score)
  expect(scores).toEqual(["1-0", "0-0"])
})

it("13.11 reports the exact batter mismatch after B retracts A's entry", () => {
  const original = handoff(writeWorked(twoBatters))
  const { entry, replay: played } = success(
    decideRetract(original, B, ref("2@A")),
  )
  expect([...original, entry]).toEqual(afterRetraction.map(readEntry))
  expectWorkedReplay(afterRetraction, played)
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return expect.unreachable("expected a replayed game")
  }
  expect(played.rows).toEqual([{
    _tag: ReplayOutcome.enums.Refused,
    event: eventRef("3@A#0"),
    inconsistency: new AssertedBatterMismatch({
      event: eventRef("3@A#0"),
      stated: PlayerId.make("d2"),
      expected: PlayerId.make("d1"),
    }),
  }])
})

it("L11 preserves two parents in file order and still refuses the fold", () => {
  const root = readEntry(twoBatters[0] ?? expect.unreachable("missing setup"))
  const left = readEntry(recordEntry("5@A", "1@A", "1@A", ball))
  const right = readEntry(recordEntry("6@B", "1@A", "1@A", ball))
  const last = {
    ...readEntry(recordEntry("7@B", "5@A", "5@A", ball)),
    parents: [right.id, left.id],
  }
  const entries = [root, left, right, last]
  const decoded = handoff(entries)
  expect(decoded).toEqual(entries)
  expect(foldLedger(decoded)).toEqual(Result.fail([
    new MultipleParents({ entry: last.id, parents: [left.id, right.id] }),
    new Fork({ parent: root.id, children: [left.id, right.id] }),
  ]))
})

it("H1 keeps both kinds of intentional walk after an unknown pitch", () => {
  const before = [
    ...prefix,
    recordEntry("8@A", "7@A", "7@A", pitch(PitchOutcome.enums.Unknown)),
  ]
  const texts = [BatterResult.enums.IntentionalWalk,
    BatterResult.enums.IntentionalWalkSignaled].map((result) => {
    const fixture = [...before, recordEntry("9@A", "8@A", "8@A",
      batterPlay(result, "murre001"))]
    const ledger = writeThroughText(fixture)
    const played = replayOf(ledger)
    expectWorkedReplay(fixture, played)
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
      return expect.unreachable("expected a replayed game")
    }
    expect(played.rows.every(
      Predicate.isTagged(ReplayOutcome.enums.Applied),
    )).toBe(true)
    return handoffText(ledger)
  })
  expect(texts[0]).not.toBe(texts[1])
})

const writeThroughText = (fixture: Parameters<typeof writeWorked>[0]) => {
  const original = writeWorked(fixture)
  const decoded = handoff(original)
  expect(decoded).toEqual(original)
  return decoded
}
