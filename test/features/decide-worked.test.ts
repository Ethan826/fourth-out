import { expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { decodeGameEntry } from "../../src/domain/game-ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { decideCorrect, decideRecord } from "../../src/features/decide.ts"
import { checkLedger } from "../../src/features/fold.ts"
import { gameOrder } from "../../src/features/order.ts"
import { currentState } from "../../src/features/replay.ts"
import {
  B, afterEntry, append, before, end, replayOf, replacement, success,
} from "../support/decisions.ts"
import { correctEntry, recordEntry } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"
import { ref } from "../support/ledger.ts"
import { eventRef, view } from "../support/step.ts"
import { expectWorkedReplay, writeWorked } from "../support/worked-decisions.ts"
import * as s1 from "../support/worked/section-13-1.ts"
import * as s2 from "../support/worked/section-13-2.ts"
import * as s3 from "../support/worked/section-13-3.ts"
import * as s4 from "../support/worked/section-13-4.ts"
import * as s5 from "../support/worked/section-13-5.ts"
import * as s6 from "../support/worked/section-13-6.ts"
import * as s7 from "../support/worked/section-13-7.ts"
import * as s8 from "../support/worked/section-13-8.ts"
import * as s9 from "../support/worked/section-13-9.ts"
import * as s10 from "../support/worked/section-13-10.ts"
import * as s11 from "../support/worked/section-13-11.ts"

it.each([
  ["13.1 box four", s1.boxFour],
  ["13.1 corrected", s1.boxFourCorrected],
  ["13.1 signaled walk", s1.signaledWalk],
  ["13.2", s2.caughtStealing],
  ["13.3", s3.handedOff],
  ["13.4 fly out", s4.flyOutCorrection],
  ["13.4 passed ball removed", s4.passedBallRemoved],
  ["13.4 hit batter", s4.hitBatterCorrection],
  ["13.4 unknown pitch", s4.unknownPitchControl],
  ["13.4 hit by pitch", s4.hitByPitchControl],
  ["13.4 typed plays", s4.importedThenTriple],
  ["13.5", s5.pitchingChange],
  ["13.8 A", s8.prefixA],
  ["13.11", s11.afterRetraction],
  ...Object.entries(s9.onPrefixX),
  ...Object.entries(s9.onPrefixY),
  ...Object.entries(s9.onPrefixZ),
])("%s through the scorer's acts, with every row and resolution",
  (_, ledger) => { writeWorked(ledger) })

it("13.6 keeps the next batter and fresh count after the ending", () => {
  const played = replayOf(writeWorked(s6.extraInning))
  expect(view(success(currentState(played)))).toMatchObject({
    inn: "B10", score: "1-2", due: "b2", count: "0-0",
  })
})

it("13.7 checks the effective events after each write across the handoff",
  () => { writeWorked(s7.undoAcrossHandoff, {}, true) })

it("13.4 refuses the unpaired correction and flags it if it came from a file",
  () => {
    const { ledger, events, target } = s4.playCorrectedAloneAttempt
    const written = writeWorked(ledger)
    const result = decideCorrect(
      written, B, ref(target), replacement(...events),
    )
    expect(result).toMatchObject({
      _tag: "Failure", failure: { _tag: "PlayInconsistentWithPitch",
        event: { ...eventRef("8@B#0"), version: ref("9@B") } },
    })
    const bad = correctEntry("9@B", target, target, ...events)
    const decodedBad = decoded(decodeGameEntry(bad))
    expectWorkedReplay([...ledger, bad], replayOf([...written, decodedBad]))
    const record = decideRecord(written.slice(0, -1), B, {
      place: end, ...replacement(...events),
    })
    expect(record).toMatchObject({
      _tag: "Failure", failure: {
        _tag: "PlayInconsistentWithPitch", event: eventRef("8@B#0"),
      },
    })
    const badRecord = recordEntry("8@B", "7@B", "7@B", ...events)
    expectWorkedReplay([...ledger.slice(0, -1), badRecord],
      replayOf([...written.slice(0, -1), decoded(decodeGameEntry(badRecord))]))
  })

it.each([
  { fixture: s8.prefixB, id: "14@A", head: "13@A",
    tag: "GameNotYetOfficial" },
  { fixture: s8.prefixC, id: "35@A", head: "34@A",
    tag: "CalledWithVisitorsLeadUnanswered" },
  { fixture: s8.prefixD, id: "34@A", head: "33@A", tag: "CalledGameTied" },
])("13.8 refuses the call at $id and flags a decoded call",
  ({ fixture, id, head, tag }) => {
    const ledger = writeWorked(fixture)
    const call = append(ledger, s8.calledForWeather)
    expect(call).toMatchObject({
      _tag: "Failure", failure: { _tag: tag, event: eventRef(`${id}#0`) },
    })
    const bad = recordEntry(id, head, head, s8.calledForWeather)
    const played = replayOf([...ledger, decoded(decodeGameEntry(bad))])
    expectWorkedReplay([...fixture, bad], played)
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed) ||
      Result.isSuccess(call)) {
      return expect.unreachable("expected the refused call row")
    }
    expect(played.rows.at(-1)).toEqual({
      _tag: ReplayOutcome.enums.Refused, event: eventRef(`${id}#0`),
      inconsistency: call.failure,
    })
  })

it.each(Object.entries(s9.attemptsWithoutOrder))(
  "13.9 %s refuses the play and the pitch in the same act",
  (_, { ledger: fixture, events }) => {
    const ledger = writeWorked(fixture)
    const [pitch, play] = events
    if (!pitch || !play) return expect.unreachable("missing pitch or play")
    expect(append(ledger, pitch, play)).toMatchObject({
      _tag: "Failure", failure: { _tag: "PlayOrderMissing",
        event: eventRef(`${String(ledger.length + 1)}@A#1`) },
    })
    expect(ledger).toHaveLength(fixture.length)
  },
)

it("13.10 writes both walks, including the retracted anchor", () => {
  const first = writeWorked(s10.firstLedger, {
    5: before("3@A"), 6: before("3@A"), 7: before("2@A"),
    9: before("3@A"), 10: afterEntry("3@A"), 11: before("10@A"),
  }, true)
  const walks = [
    [1], [1, 2], [1, 2, 3], [1, 2, 3, 4],
    [1, 2, 5, 3, 4], [1, 2, 5, 6, 3, 4], [1, 7, 2, 5, 6, 3, 4],
    [1, 7, 2, 5, 6, 3, 4], [1, 7, 2, 5, 6, 9, 3, 4],
    [1, 7, 2, 5, 6, 9, 3, 10, 4], [1, 7, 2, 5, 6, 9, 3, 11, 10, 4],
    [1, 7, 2, 5, 6, 9, 3, 11, 10, 4],
  ]
  walks.forEach((walk, index) => {
    expect(gameOrder(success(checkLedger(first.slice(0, index + 1))))
      .map(({ counter }) => counter)).toEqual(walk)
  })
  const second = writeWorked(s10.secondLedger, {
    4: afterEntry("2@A"), 5: before("3@A"),
  }, true)
  expect(gameOrder(success(checkLedger(second)))).toEqual(
    [1, 2, 4, 5, 3].map((counter) => ref(`${String(counter)}@A`)),
  )
})
