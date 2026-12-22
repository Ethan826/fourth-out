// The mark on an event as encoded (T06g rulings 2 and 8): optional, so
// every existing fixture decodes and encodes as before with no key added;
// each kind round-trips through the event codec and the handoff file; and
// the decoder refuses a kind not allowed on the event, a missing or
// out-of-range umpire's count, a null and an unknown kind.
import { describe, expect, it } from "@effect/vitest"
import {
  decodeGameEvent, encodeGameEvent, type EncodedGameEvent,
} from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  batterPlayControl, pitchControl, substitutionControl,
} from "../support/controls.ts"
import { success } from "../support/decisions.ts"
import {
  continued, kinds, markedStrikeout, markedWalk, reentry,
} from "../support/divergence.ts"
import { recordEntry } from "../support/encoded.ts"
import { refused } from "../support/event-refusals.ts"
import { handoff, readEntry } from "../support/handoff.ts"
import { decoded } from "../support/issues.ts"
import { fielder } from "../support/substitutions.ts"

const walkMark = markedWalk("d1")
const strikeoutMark = markedStrikeout("d1")
const pitchMark = continued("F", 3, 2)
const reentryMark = reentry(Team.enums.HomeTeam, "h7",
  fielder(FieldingPosition.enums.CenterField), 7)

/** Each kind of mark on the event that may carry it. */
const marked: ReadonlyArray<readonly [string, EncodedGameEvent]> = [
  ["walk on 3-2", walkMark],
  ["strikeout on 2-2", strikeoutMark],
  ["pitch after ball four", pitchMark],
  ["re-entry", reentryMark],
]

/** The encoded event after a strict decode and encode. */
const reencoded = (event: unknown) =>
  success(encodeGameEvent(decoded(decodeGameEvent(event))))

/** The pitch control with the mark given. */
const pitchMarked = (divergence: unknown) =>
  ({ ...pitchControl, divergence })

/** The pitch control with the umpire's count given. */
const umpireCount = (balls: unknown, strikes: unknown) => pitchMarked({
  kind: kinds.MissedCountContinued, umpireCount: { balls, strikes },
})

describe("existing fixtures", () => {
  // The worked ledgers are checked byte for byte in
  // divergence-fixtures.test.ts.
  it.each([
    ["pitch control", pitchControl], ["batter play", batterPlayControl],
    ["substitution control", substitutionControl],
  ])("the %s encodes with no divergence key", (_, control) => {
    expect(reencoded(control)).toStrictEqual(control)
  })
})

describe("each mark round-trips", () => {
  it.each(marked)("a marked %s, through the event codec", (_, event) => {
    expect(reencoded(event)).toStrictEqual(event)
  })

  it("every mark, through the handoff file", () => {
    const entries = [readEntry(recordEntry("2@A", "1@A", "1@A",
      walkMark, strikeoutMark, pitchMark, reentryMark))]
    expect(handoff(entries)).toEqual(entries)
  })
})

describe("decoding refuses", () => {
  it.each([
    ["a pitch mark on a batter play", kinds.MissedCountContinued],
    ["a re-entry mark on a batter play", kinds.ImproperReentry],
    ["an unknown kind", "missedCountBalk"],
    ["null", null],
  ])("%s", (_, divergence) => {
    expect(refused({ ...batterPlayControl, divergence }))
      .toEqual([["divergence"]])
  })

  it.each([
    kinds.MissedCountWalk, kinds.MissedCountContinued, null,
  ])("%s on a substitution", (divergence) => {
    expect(refused({ ...substitutionControl, divergence }))
      .toEqual([["divergence"]])
  })

  it.each([kinds.MissedCountWalk, kinds.ImproperReentry])(
    "%s on a pitch", (kind) => {
      expect(refused(pitchMarked({ kind, umpireCount: {
        balls: 3, strikes: 2,
      } }))).toEqual([["divergence", "kind"]])
    },
  )

  it("a pitch mark with no umpire's count", () => {
    expect(refused(pitchMarked({ kind: kinds.MissedCountContinued })))
      .toEqual([["divergence", "umpireCount"]])
  })

  it("a bare kind on a pitch, and null", () => {
    expect(refused(pitchMarked(kinds.MissedCountContinued)))
      .toEqual([["divergence"]])
    expect(refused(pitchMarked(null))).toEqual([["divergence"]])
  })

  it.each([[4, 2], [1.5, 2], [null, 2], [-1, 2]])(
    "%s balls", (balls, strikes) => {
      expect(refused(umpireCount(balls, strikes)))
        .toEqual([["divergence", "umpireCount", "balls"]])
    },
  )

  it.each([[3, 3], [3, 1.5], [3, null]])("%s-%s strikes", (balls, strikes) => {
    expect(refused(umpireCount(balls, strikes)))
      .toEqual([["divergence", "umpireCount", "strikes"]])
  })

  it("an excess key in a pitch mark", () => {
    expect(refused(pitchMarked({
      kind: kinds.MissedCountContinued,
      umpireCount: { balls: 3, strikes: 2 },
      note: "late",
    }))).toEqual([["divergence", "note"]])
  })
})
