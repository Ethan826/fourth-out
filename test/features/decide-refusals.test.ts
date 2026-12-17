import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Half, Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import {
  decodeGameEntry, type GameEntry,
} from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import {
  EntryNotInLedger, NothingToUndo, RecordAfterError,
  decideCorrect, decideRecord, decideRetract, decideUndo,
} from "../../src/features/decide.ts"
import {
  AnchorNotEvent, CorrectionOfRetracted, ReplacementKindMismatch,
  RetractionOfRetracted, TargetKindMismatch,
} from "../../src/features/fold.ts"
import { currentState } from "../../src/features/replay.ts"
import { GameNotYetOfficial } from "../../src/features/step.ts"
import {
  A, B, afterEntry, append, before, end, opened, replayOf, replacement,
  success,
} from "../support/decisions.ts"
import { recordEntry } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment } from "../support/plays.ts"
import { eventRef, setupOf, startOf } from "../support/step.ts"
import { calledForWeather } from "../support/worked/section-13-8.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const raw = (input: unknown) => decoded(decodeGameEntry(input))
const setup = setupOf(boxFourSetup)
const H = Team.enums.HomeTeam
const homeCard = boxFourSetup.lineups[H]
const [leadoff, , ...rest] = homeCard.slots
const badSetup: EncodedGameSetup = {
  ...boxFourSetup,
  lineups: {
    ...boxFourSetup.lineups,
    [H]: { ...homeCard, slots: [leadoff, leadoff, ...rest] },
  },
}
const legalReplacement = { _tag: EntryKind.enums.Setup, setup }
const illegalReplacement = {
  _tag: EntryKind.enums.Setup, setup: setupOf(badSetup),
}

it("checks named entries, legal anchor kinds, and correction versions", () => {
  const root = opened().entry
  const pitch = success(append([root], ball)).entry
  const correction = success(decideCorrect(
    [root, pitch], A, pitch.id, replacement(ball),
  )).entry
  const ledger = [root, pitch, correction]
  const last = success(decideRetract(ledger, A, pitch.id)).entry
  const outOfForce = [...ledger, last]
  const named = ref("70@B")
  const next = ref("5@B")
  const insert = (place: ReturnType<typeof before>) =>
    decideRecord(outOfForce, B, { ...replacement(comment("insert")), place })
  expect(success(insert(before("2@A"))).entry.act)
    .toMatchObject({ anchor: root.id })
  expect(success(insert(afterEntry("2@A"))).entry.act)
    .toMatchObject({ anchor: pitch.id })
  expect(insert(before("70@B"))).toEqual(Result.fail(
    new EntryNotInLedger({ named }),
  ))
  expect(success(insert(afterEntry("1@A"))).entry.act)
    .toMatchObject({ anchor: root.id })
  for (const place of [before("1@A"), afterEntry("3@A"), afterEntry("4@A")]) {
    if (!("entry" in place)) return expect.unreachable("no anchor")
    expect(insert(place)).toEqual(Result.fail(
      new AnchorNotEvent({ entry: next, anchor: place.entry }),
    ))
  }
  for (const target of [pitch.id, correction.id]) {
    expect(decideCorrect(outOfForce, B, target, illegalReplacement))
      .toEqual(Result.fail(new CorrectionOfRetracted({
        entry: next, target: pitch.id,
      })))
  }
  expect(decideCorrect(outOfForce, B, last.id, replacement(ball)))
    .toEqual(Result.fail(new TargetKindMismatch({
      entry: next, target: last.id,
    })))
  expect(decideRetract(outOfForce, B, pitch.id)).toEqual(Result.fail(
    new RetractionOfRetracted({ entry: next, target: pitch.id }),
  ))
  expect(decideRetract(outOfForce, B, root.id)).toEqual(Result.fail(
    new TargetKindMismatch({ entry: next, target: root.id }),
  ))
  expect(success(decideRetract(outOfForce, B, last.id)).entry.act)
    .toMatchObject({ target: last.id })
  expect(decideUndo(outOfForce, B)).toEqual(Result.fail(
    new NothingToUndo({ device: B }),
  ))
  expect(decideCorrect(ledger, B, pitch.id, illegalReplacement))
    .toEqual(Result.fail(new ReplacementKindMismatch({
      entry: ref("4@B"), target: correction.id,
    })))
  expect(decideCorrect(ledger, B, root.id, replacement(ball)))
    .toEqual(Result.fail(new ReplacementKindMismatch({
      entry: ref("4@B"), target: root.id,
    })))
  expect(success(decideCorrect(ledger, B, root.id, legalReplacement)).entry.act)
    .toMatchObject({ target: root.id })
})

it("names the retracted entry first when both correction and record are out",
  () => {
    const root = opened().entry
    const record = success(append([root], ball)).entry
    const recorded = [root, record]
    const correction = success(decideCorrect(
      recorded, A, record.id, replacement(ball),
    )).entry
    const corrected = [...recorded, correction]
    const withoutRecord = success(decideRetract(corrected, A, record.id)).entry
    const partial = [...corrected, withoutRecord]
    const withoutCorrection = success(decideRetract(
      partial, A, correction.id,
    )).entry
    const ledger = [...partial, withoutCorrection]
    const original = [...ledger]
    for (const named of [correction.id, record.id]) {
      expect(decideCorrect(ledger, B, named, replacement(ball))).toEqual(
        Result.fail(new CorrectionOfRetracted({
          entry: ref("6@B"), target: named,
        })),
      )
    }
    expect(ledger).toEqual(original)
  })

it("reads a caller's ledger once and keeps the state at a first refusal",
  () => {
    const root = opened().entry
    const bad = raw(recordEntry("2@A", "1@A", "1@A", calledForWeather))
    const played = replayOf([root, bad])
    expect(currentState(played)).toEqual(Result.succeed(startOf()))
    expect(played).toMatchObject({
      rows: [{ _tag: ReplayOutcome.enums.Refused,
        inconsistency: new GameNotYetOfficial({
          event: eventRef("2@A#0"), inning: 1, half: Half.enums.Top, outs: 0,
        }) }],
    })
    let reads = 0
    const once: Iterable<GameEntry> = {
      [Symbol.iterator]() {
        reads += 1
        return (reads === 1 ? [root] : [])[Symbol.iterator]()
      },
    }
    expect(append(once, ball)).toEqual(append([root], ball))
    expect(reads).toBe(1)
  })

it("refuses an append but allows an insert just before the refused event",
  () => {
    const root = opened().entry
    const bad = raw(recordEntry("2@A", "1@A", "1@A", calledForWeather))
    // The newer sibling comes first in the walk and has a different ID
    // from the anchor shared by both siblings.
    const preceding = raw(recordEntry("3@A", "2@A", "1@A", ball))
    const ledger = [root, bad, preceding]
    const refused = eventRef("2@A#0")
    const harmless = replacement(comment("scorer's note"))

    expect(decideRecord(ledger, B, { ...harmless, place: end }))
      .toEqual(Result.fail(new RecordAfterError({ refused })))

    const insert = success(decideRecord(ledger, B, {
      ...harmless, place: before("2@A"),
    }))
    expect(insert.entry.act).toMatchObject({ anchor: preceding.id })
    expect(insert.replay).toEqual(replayOf([...ledger, insert.entry]))
    expect(insert.replay).toMatchObject({
      rows: [
        { _tag: ReplayOutcome.enums.Applied, event: eventRef("3@A#0") },
        { _tag: ReplayOutcome.enums.Applied, event: eventRef("4@B#0") },
        { _tag: ReplayOutcome.enums.Refused, event: refused },
      ],
    })
  },
)
