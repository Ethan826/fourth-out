import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { NothingToUndo } from "../../src/domain/decisions.ts"
import { GameNotYetOfficial } from "../../src/domain/ending-refusals.ts"
import { Half } from "../../src/domain/game.ts"
import { encodeGameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import {
  decideCorrect,
  decideRecord,
  decideRetract,
  decideUndo,
} from "../../src/features/decide.ts"
import { CorrectionOfRetracted, checkLedger } from "../../src/features/fold.ts"
import { gameOrder } from "../../src/features/order.ts"
import {
  currentState,
  stateAt,
} from "../../src/features/replay.ts"
import {
  A, B, afterEntry, append, before, opened, replayOf, replacement, success,
} from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment, strikeout } from "../support/plays.ts"
import { eventRef, startOf } from "../support/step.ts"
import { calledForWeather } from "../support/worked/section-13-8.ts"

it("lists every row and stops at an error introduced by an earlier insert",
  () => {
    const root = opened().entry
    const first = success(append([root], strikeout("d1"))).entry
    const tail = success(append([root, first], comment("tail"))).entry
    const ledger = [root, first, tail]
    const snapshot = ledger.map((entry) => success(encodeGameEntry(entry)))
    const insert = success(decideRecord(ledger, B, {
      ...replacement(strikeout("d1")), place: before("2@A"),
    }))
    expect(insert.entry).toMatchObject({
      id: ref("4@B"), parents: [ref("3@A")],
      act: { anchor: ref("1@A") },
    })
    const changed = [...ledger, insert.entry]
    const refusal = eventRef("2@A#0")
    expect(insert.replay).toEqual(replayOf(changed))
    expect(insert.replay).toMatchObject({
      _tag: ReplayResult.enums.Replayed,
      rows: [
        { _tag: ReplayOutcome.enums.Applied, event: eventRef("4@B#0") },
        { _tag: ReplayOutcome.enums.Refused, event: refusal,
          inconsistency: { _tag: "AssertedBatterMismatch", event: refusal } },
        { _tag: ReplayOutcome.enums.AfterError, event: eventRef("3@A#0"),
          refused: refusal },
      ],
    })
    const atInsert = stateAt(insert.replay, Option.some(eventRef("4@B#0")))
    expect(currentState(insert.replay)).toEqual(atInsert)
    for (const event of [refusal, eventRef("3@A#0")]) {
      expect(stateAt(insert.replay, Option.some(event))).toMatchObject({
        _tag: "Failure", failure: { _tag: "StateAfterRefusal", event,
          refused: refusal },
      })
    }
    for (const attempt of [
      append(changed, ball),
      decideCorrect(changed, A, tail.id, replacement(comment("fixed"))),
    ]) {
      expect(attempt).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordAfterError", refused: refusal },
      })
    }
    const fix = success(decideCorrect(
      changed, A, first.id, replacement(comment("fixed")),
    ))
    expect(fix.entry.act).toMatchObject({ target: first.id })
    expect(fix.replay).toMatchObject({
      rows: Array.from({ length: 3 }, () => ({
        _tag: ReplayOutcome.enums.Applied,
      })),
    })
    const illegal = decideRecord(ledger, B, {
      ...replacement(calledForWeather), place: before("2@A"),
    })
    expect(illegal).toEqual(Result.fail(new GameNotYetOfficial({
      event: eventRef("4@B#0"), inning: 1, half: Half.enums.Top, outs: 0,
    })))
    expect(ledger.map((entry) => success(encodeGameEntry(entry))))
      .toEqual(snapshot)
  })

it("checks every item of a multi-event act and every field of a reference",
  () => {
    const initial = opened()
    const ledger = [initial.entry]
    const good = success(append(ledger, ball, comment("second item")))
    expect(currentState(initial.replay)).toEqual(Result.succeed(startOf()))
    expect(stateAt(good.replay, Option.none())).toEqual(currentState(
      initial.replay,
    ))
    const first = eventRef("2@A#0")
    const second = eventRef("2@A#1")
    const shown = { ...first, label: "first pitch" }
    expect(stateAt(good.replay, Option.some(shown))).toEqual(
      stateAt(good.replay, Option.some(first)),
    )
    expect(stateAt(good.replay, Option.some(first))).not.toEqual(
      stateAt(good.replay, Option.none()),
    )
    expect(currentState(good.replay)).toEqual(
      stateAt(good.replay, Option.some(second)),
    )
    for (const event of [
      { ...first, item: 2 },
      { ...first, entry: ref("1@A") },
      { ...first, version: ref("1@A") },
    ]) {
      expect(stateAt(good.replay, Option.some(event))).toMatchObject({
        _tag: "Failure", failure: { _tag: "EventNotReplayed", event },
      })
    }
    expect(append(ledger, comment("first item"), calledForWeather))
      .toEqual(Result.fail(new GameNotYetOfficial({
        event: second, inning: 1, half: Half.enums.Top, outs: 0,
      })))
    expect(ledger).toEqual([initial.entry])
  })

it("uses the game-order anchor and global counter after corrections", () => {
  const root = opened().entry
  const first = success(append([root], ball)).entry
  const change = success(decideCorrect(
    [root, first], B, first.id, replacement(ball),
  )).entry
  const ledger = [root, first, change]
  expect(success(append(ledger, ball)).entry).toMatchObject({
    id: ref("4@A"), parents: [change.id], act: { anchor: first.id },
  })
  const secondChange = success(decideCorrect(
    ledger, A, first.id, replacement(comment("new version")),
  )).entry
  const changed = [...ledger, secondChange]
  const bySubject = success(decideCorrect(
    changed, B, first.id, replacement(ball),
  ))
  const byOldCorrection = success(decideCorrect(
    changed, B, change.id, replacement(ball),
  ))
  expect(bySubject).toEqual(byOldCorrection)
  expect(bySubject.entry.act).toMatchObject({ target: secondChange.id })
  const stale = eventRef("2@A#0")
  expect(stateAt(bySubject.replay, Option.some(stale))).toMatchObject({
    _tag: "Failure", failure: { _tag: "EventNotReplayed", event: stale },
  })
  const retracted = success(decideRetract(ledger, A, first.id)).entry
  expect(success(append([...ledger, retracted], ball)).entry.act)
    .toMatchObject({ anchor: root.id })
})

it("undo takes the other device's newest act and can itself be retracted",
  () => {
    const root = opened().entry
    const first = success(append([root], ball)).entry
    const second = success(append([root, first], ball)).entry
    const third = success(decideRecord([root, first, second], B, {
      ...replacement(comment("other device")), place: afterEntry("3@A"),
    })).entry
    const ledger = [root, first, second, third]
    const undo = success(decideUndo(ledger, A))
    expect(undo.entry.act).toMatchObject({
      _tag: EntryKind.enums.Retract, target: third.id,
    })
    const next = [...ledger, undo.entry]
    const twice = success(decideUndo(next, A))
    expect(twice.entry.act).toMatchObject({ target: second.id })
    const restored = success(decideRetract(next, B, undo.entry.id))
    expect(restored.entry.act).toMatchObject({ target: undo.entry.id })
    expect(restored.replay).toEqual(replayOf(ledger))
    const remaining = [...next, twice.entry]
    const last = success(decideUndo(remaining, A))
    expect(last.entry.act).toMatchObject({ target: first.id })
    expect(decideUndo([...remaining, last.entry], A))
      .toEqual(Result.fail(new NothingToUndo()))
  })

it("places two inserts on opposite sides of the same anchor in write order",
  () => {
    const root = opened().entry
    const first = success(append([root], comment("anchor event"))).entry
    const ledger = [root, first]
    const compare = (place: ReturnType<typeof before>) => {
      const one = success(decideRecord(ledger, A, {
        place, ...replacement(comment("insert one")),
      }))
      const two = success(decideRecord([...ledger, one.entry], B, {
        place, ...replacement(comment("insert two")),
      }))
      const walk = gameOrder(success(checkLedger([
        ...ledger, one.entry, two.entry,
      ])))
      return { one: one.entry.act, two: two.entry.act, walk }
    }
    expect(compare(before("2@A"))).toMatchObject({
      one: { anchor: root.id }, two: { anchor: ref("3@A") },
      walk: [root.id, ref("3@A"), ref("4@B"), first.id],
    })
    expect(compare(afterEntry("2@A"))).toMatchObject({
      one: { anchor: first.id }, two: { anchor: first.id },
      walk: [root.id, first.id, ref("4@B"), ref("3@A")],
    })
  })

it("anchors an end record on the last remaining event after a retraction",
  () => {
    const root = opened().entry
    const first = success(append([root], ball)).entry
    const second = success(append([root, first], ball)).entry
    const ledger = [root, first, second]
    const removed = success(decideRetract(ledger, B, second.id)).entry
    const written = success(append([...ledger, removed], ball))
    expect(written.entry).toMatchObject({
      id: ref("5@A"), parents: [removed.id], act: { anchor: first.id },
    })
  })

it("distinguishes an old retracted correction from its live subject", () => {
  const root = opened().entry
  const record = success(append([root], ball)).entry
  const original = [root, record]
  const old = success(decideCorrect(
    original, B, record.id, replacement(ball),
  )).entry
  const withOld = [...original, old]
  const current = success(decideCorrect(
    withOld, A, record.id, replacement(ball),
  )).entry
  const corrected = [...withOld, current]
  const retract = success(decideRetract(corrected, B, old.id)).entry
  const ledger = [...corrected, retract]
  const refusal = new CorrectionOfRetracted({
    entry: ref("6@B"), target: old.id,
  })
  expect(decideCorrect(ledger, B, old.id, replacement(ball))).toEqual(
    Result.fail(refusal),
  )
  expect(success(decideCorrect(ledger, B, record.id, replacement(ball)))
    .entry.act).toMatchObject({ target: current.id })
})
