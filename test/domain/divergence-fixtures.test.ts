// Every worked fixture of design section 13 as encoded before the mark
// (T06g ruling 2; correction F4): each stored entry, corrections,
// retractions and undo included, and each attempted event decodes and
// encodes to the same serialized text, so no fixture gains a divergence
// key, even an empty one, and none loses a key or changes its order.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, String } from "effect"
import { decodeGameEvent, encodeGameEvent } from "../../src/domain/events.ts"
import {
  encodeGameEntry, type EncodedGameEntry,
} from "../../src/domain/game-ledger.ts"
import {
  canonicalJson, header, trailer,
} from "../../src/format/handoff/json.ts"
import { success } from "../support/decisions.ts"
import { handoffText, readEntry } from "../support/handoff.ts"
import { decoded } from "../support/issues.ts"
import {
  boxFour, boxFourCorrected, intentionalWalk, passedBall, prefix, signaledWalk,
} from "../support/worked/section-13-1.ts"
import { caughtStealing } from "../support/worked/section-13-2.ts"
import { foulOnB, handedOff, onDeviceA } from "../support/worked/section-13-3.ts"
import {
  beforePlayCorrectedAlone, flyOutCorrection, hitBatterCorrection,
  hitByPitchControl, imported, importedThenTriple, passedBallRemoved,
  playCorrectedAloneAttempt, unknownPitchControl,
} from "../support/worked/section-13-4.ts"
import { pitchingChange } from "../support/worked/section-13-5.ts"
import { extraInning } from "../support/worked/section-13-6.ts"
import { undoAcrossHandoff } from "../support/worked/section-13-7.ts"
import {
  calledForWeather, prefixA, prefixB, prefixC, prefixD, refusedCalls,
} from "../support/worked/section-13-8.ts"
import {
  attemptsWithoutOrder, onPrefixX, onPrefixY, onPrefixZ, prefixX, prefixY,
  prefixZ,
} from "../support/worked/section-13-9.ts"
import { firstLedger, secondLedger } from "../support/worked/section-13-10.ts"
import {
  afterRetraction, onDeviceA as retractedOnA,
} from "../support/worked/section-13-11.ts"

/** Each worked ledger, by its name in section 13. */
const ledgers: ReadonlyArray<readonly [string, ReadonlyArray<EncodedGameEntry>]> = [
  ["13.1 prefix", prefix],
  ["13.1 box four", boxFour],
  ["13.1 box four corrected", boxFourCorrected],
  ["13.1 signaled walk", signaledWalk],
  ["13.1 passed ball and intentional walk", [passedBall, intentionalWalk]],
  ["13.2 caught stealing", caughtStealing],
  ["13.3 on device A", onDeviceA],
  ["13.3 foul on B", [foulOnB]],
  ["13.3 handed off", handedOff],
  ["13.4 fly out correction", flyOutCorrection],
  ["13.4 passed ball removed", passedBallRemoved],
  ["13.4 before play corrected alone", beforePlayCorrectedAlone],
  ["13.4 hit batter correction", hitBatterCorrection],
  ["13.4 unknown pitch control", unknownPitchControl],
  ["13.4 hit by pitch control", hitByPitchControl],
  ["13.4 imported", imported],
  ["13.4 imported then triple", importedThenTriple],
  ["13.5 pitching change", pitchingChange],
  ["13.6 extra inning", extraInning],
  ["13.7 undo across handoff", undoAcrossHandoff],
  ["13.8 prefix A", prefixA],
  ["13.8 prefix B", prefixB],
  ["13.8 prefix C", prefixC],
  ["13.8 prefix D", prefixD],
  ["13.9 prefix X", prefixX],
  ["13.9 prefix Y", prefixY],
  ["13.9 prefix Z", prefixZ],
  ...[onPrefixX, onPrefixY, onPrefixZ].flatMap((plays) =>
    Object.entries(plays).map(([name, ledger]) =>
      [`13.9 ${name}`, ledger] as const)),
  ...Object.entries(attemptsWithoutOrder).map(([name, attempt]) =>
    [`13.9 ${name}'s ledger`, attempt.ledger] as const),
  ["13.10 first ledger", firstLedger],
  ["13.10 second ledger", secondLedger],
  ["13.11 on device A", retractedOnA],
  ["13.11 after retraction", afterRetraction],
]

/** Each worked event tried without being stored, by its name. */
const attempted: ReadonlyArray<readonly [string, unknown]> = [
  ["13.4 play corrected alone", playCorrectedAloneAttempt.events[0]],
  ["13.8 called for weather", calledForWeather],
  ...Object.entries(refusedCalls).map(([name, call]) =>
    [`13.8 ${name}`, call] as const),
  ...Object.entries(attemptsWithoutOrder).flatMap(([name, attempt]) =>
    attempt.events.map((event, index) =>
      [`13.9 ${name} event ${index.toString()}`, event] as const)),
]

/** A value's canonical JSON, the spelling the handoff file stores. */
const canonical = (value: unknown): string => success(canonicalJson(value))

/** The canonical text of an entry after a strict decode and encode. */
const entryText = (entry: EncodedGameEntry): string =>
  canonical(success(encodeGameEntry(readEntry(entry))))

/** The canonical text of an event after a strict decode and encode. */
const eventText = (event: unknown): string =>
  canonical(success(encodeGameEvent(decoded(decodeGameEvent(event)))))

/** The handoff file a ledger is written to, spelled from the fixture. */
const fileOf = (ledger: ReadonlyArray<EncodedGameEntry>): string =>
  Arr.join([
    header, ...ledger.map(canonical), trailer(ledger.length), String.empty,
  ], "\n")

describe("every worked fixture encodes byte for byte as written", () => {
  it.each(ledgers)("%s: each entry", (_, ledger) => {
    for (const entry of ledger) {
      expect(success(encodeGameEntry(readEntry(entry)))).toStrictEqual(entry)
      expect(entryText(entry)).toBe(canonical(entry))
    }
  })

  it.each(ledgers)("%s: the handoff file", (_, ledger) => {
    expect(handoffText(ledger.map(readEntry))).toBe(fileOf(ledger))
  })

  it.each(attempted)("%s: the event", (_, event) => {
    expect(success(encodeGameEvent(decoded(decodeGameEvent(event)))))
      .toStrictEqual(event)
    expect(eventText(event)).toBe(canonical(event))
  })

  it("no fixture's text holds a divergence key", () => {
    const texts = [
      ...ledgers.flatMap(([, ledger]) => ledger.map(entryText)),
      ...attempted.map(([, event]) => eventText(event)),
    ]
    expect(texts.filter((text) => text.includes("divergence"))).toEqual([])
  })
})
