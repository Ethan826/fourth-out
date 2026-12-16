// The worked examples of design sections 13.1 to 13.11 as stored ledgers
// (T03): every entry of every fixture decodes strictly from its encoded
// form and encodes back to it, and every ledger folds with no refusal.
// Section 13.1's first ledger is also folded with every reference
// asserted.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import {
  decodeGameEvent,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import {
  decodeGameEntry,
  encodeGameEntry,
  type EncodedGameEntry,
  type GameEntry,
} from "../../src/domain/game-ledger.ts"
import { decodeGameSetup } from "../../src/domain/game.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { id } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"
import { ref } from "../support/ledger.ts"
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
import { boxFourSetup } from "../support/worked/setup.ts"

/** Every stored ledger of section 13, by name. */
const ledgers: Readonly<Record<string, ReadonlyArray<EncodedGameEntry>>> = {
  "13.1 box four": s1.boxFour,
  "13.1 corrected": s1.boxFourCorrected,
  "13.1 signaled walk": s1.signaledWalk,
  "13.2": s2.caughtStealing,
  "13.3 device A": s3.onDeviceA,
  "13.3 handed off": s3.handedOff,
  "13.4 fly out": s4.flyOutCorrection,
  "13.4 passed ball removed": s4.passedBallRemoved,
  "13.4 hit batter": s4.hitBatterCorrection,
  "13.4 unknown pitch": s4.unknownPitchControl,
  "13.4 hit by pitch": s4.hitByPitchControl,
  "13.4 before the play is corrected alone": s4.beforePlayCorrectedAlone,
  "13.4 imported": s4.imported,
  "13.4 imported then triple": s4.importedThenTriple,
  "13.5": s5.pitchingChange,
  "13.6": s6.extraInning,
  "13.7": s7.undoAcrossHandoff,
  "13.8 A": s8.prefixA,
  "13.8 B": s8.prefixB,
  "13.8 C": s8.prefixC,
  "13.8 D": s8.prefixD,
  "13.9 X": s9.prefixX,
  "13.9 Y": s9.prefixY,
  "13.9 Z": s9.prefixZ,
  ...Object.fromEntries(
    Object.entries({ ...s9.onPrefixX, ...s9.onPrefixY, ...s9.onPrefixZ }).map(
      ([name, ledger]) => [`13.9 ${name}`, ledger],
    ),
  ),
  "13.10 first": s10.firstLedger,
  "13.10 second": s10.secondLedger,
  "13.11 device A": s11.onDeviceA,
  "13.11 after retraction": s11.afterRetraction,
}

/** A fixture's entries, decoded. */
const decodedLedger = (
  ledger: ReadonlyArray<EncodedGameEntry>,
): ReadonlyArray<GameEntry> => ledger.map((entry) => decoded(decodeGameEntry(entry)))

describe("the fixtures of section 13", () => {
  it.each(Object.entries(ledgers))(
    "%s decodes, encodes back to its form, and folds",
    (_, ledger) => {
      const entries = decodedLedger(ledger)
      expect(entries.map((entry) => decoded(encodeGameEntry(entry)))).toEqual(ledger)
      expect(Result.isSuccess(foldLedger(entries))).toBe(true)
    },
  )

  it("the setup decodes by itself", () => {
    expect(Result.isSuccess(decodeGameSetup(boxFourSetup))).toBe(true)
  })

  it("the refused calls of 13.8 are kept apart from every ledger", () => {
    expect(Object.keys(s8.refusedCalls)).toEqual(["afterB", "afterC", "afterD"])
    expect(s8.prefixB).toHaveLength(13)
    expect(s8.prefixC).toHaveLength(34)
    expect(s8.prefixD).toHaveLength(33)
  })
})

/** Every event of an attempt, decoded as an event alone. */
const attemptDecodes = (events: ReadonlyArray<EncodedGameEvent>) =>
  events.every((event) => Result.isSuccess(decodeGameEvent(event)))

// An act whose own events the step refuses at their place is refused by
// its decide function and writes nothing (design section 5.4). Such an
// act is an attempt, kept beside the ledger it was tried on and never in
// it (review mxq6fkan-how1ag, F5).
describe("attempts refused at their own place are no stored entry", () => {
  it("13.4: the correction of 8@B alone, tried on the ledger up to 8@B", () => {
    const { ledger, target, events } = s4.playCorrectedAloneAttempt
    expect(ledger).toBe(s4.beforePlayCorrectedAlone)
    expect(ledger.map((entry) => entry.id)).not.toContainEqual(id("9@B"))
    expect(ledger.at(-1)?.id).toEqual(id("8@B"))
    expect(target).toBe("8@B")
    expect(attemptDecodes(events)).toBe(true)
  })

  it("13.9: P0, M1 and M2 without an order, each tried on its prefix", () => {
    expect(Object.keys(s9.attemptsWithoutOrder)).toEqual(["P0", "M1WithoutOrder", "M2WithoutOrder"])
    const stored = Object.keys({ ...s9.onPrefixX, ...s9.onPrefixY, ...s9.onPrefixZ })
    expect(stored).not.toContain("P0")
    expect(stored).not.toContain("M1WithoutOrder")
    expect(stored).not.toContain("M2WithoutOrder")
    const { P0, M1WithoutOrder, M2WithoutOrder } = s9.attemptsWithoutOrder
    expect(P0.ledger).toBe(s9.prefixY)
    expect(M1WithoutOrder.ledger).toBe(s9.prefixX)
    expect(M2WithoutOrder.ledger).toBe(s9.prefixX)
    for (const attempt of [P0, M1WithoutOrder, M2WithoutOrder]) {
      expect(attemptDecodes(attempt.events)).toBe(true)
    }
  })
})

describe("foldLedger over section 13.1's first ledger", () => {
  it("gives the setup, the events in game order, and every reference", () => {
    const game = Result.getOrUndefined(foldLedger(decodedLedger(s1.boxFour)))
    expect(game?.setup.entry).toEqual(ref("1@A"))
    expect(game?.setup.version).toEqual(ref("1@A"))
    expect(game?.setup.setup).toEqual(decoded(decodeGameSetup(boxFourSetup)))
    const refs = [
      ["2@A", 0], ["3@A", 0], ["4@A", 0], ["5@A", 0], ["6@A", 0], ["7@A", 0],
      ["8@A", 0], ["8@A", 1], ["9@A", 0], ["9@A", 1], ["9@A", 2], ["9@A", 3],
    ] as const
    expect(game?.events.map((each) => each.ref)).toEqual(
      refs.map(([entry, item]) => ({ entry: ref(entry), version: ref(entry), item })),
    )
    const recorded = decodedLedger(s1.boxFour).slice(1)
    expect(game?.events.map((each) => each.event)).toEqual(
      recorded.flatMap((entry) => ("events" in entry.act ? entry.act.events : [])),
    )
    expect(game?.head).toEqual(ref("9@A"))
  })
})
