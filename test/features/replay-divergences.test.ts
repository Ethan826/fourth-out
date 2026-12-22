// The game-level list of divergences (T06g ruling 5): each applied marked
// event among the effective events, in replay order, with its effective
// reference, kind and rule. Refused events and those after an error add
// nothing, and the ledger's corrections, retractions and undo change the
// list as they change the effective events.
import { describe, expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import { stateAt } from "../../src/features/replay.ts"
import {
  boxFourLedger, entry, kinds, listed, markedStrikeout, markedWalk, pitches,
  replayed,
} from "../support/divergence.ts"
import { correctEntry, retractEntry } from "../support/encoded.ts"
import { ball, walk } from "../support/plays.ts"
import { after, at, eventRef, startOf } from "../support/step.ts"

/** Five pitches to 3-2, then a marked walk of d1 at 7@A. */
const markedFullCount = [...pitches("BCBBC"), markedWalk("d1")]

/** The ledger of `markedFullCount`, whose head is 7@A. */
const walked = boxFourLedger(...markedFullCount)

/** The walk's entry, in the version given. */
const walkEntry = (text = "7@A#0") =>
  entry(text, kinds.MissedCountWalk, "8.02(c)")

describe("the list of a replay", () => {
  it("is empty for a game with no marks", () => {
    expect(listed(boxFourLedger(...pitches("BBBB"), walk("d1")))).toEqual([])
  })

  it("lists two marks in replay order", () => {
    const ledger = boxFourLedger(
      ...markedFullCount, ...pitches("BBCC"), markedStrikeout("d2"),
    )
    expect(listed(ledger)).toEqual([
      walkEntry(),
      entry("12@A#0", kinds.MissedCountStrikeout, "8.02(c)"),
    ])
  })

  it("leaves out a refused marked event and one after the error", () => {
    const ledger = boxFourLedger(
      ...markedFullCount, ...pitches("BBBB"), markedWalk("d2"),
      markedStrikeout("d3"),
    )
    const played = replayed(ledger)
    expect(played.rows.slice(-2)).toMatchObject([
      { _tag: ReplayOutcome.enums.Refused, event: eventRef("12@A#0") },
      { _tag: ReplayOutcome.enums.AfterError, event: eventRef("13@A#0") },
    ])
    expect(played.divergences).toEqual([walkEntry()])
  })
})

describe("the ledger's edits change the list", () => {
  it("a retraction of the marked event empties it", () => {
    expect(listed([...walked, retractEntry("8@A", "7@A", "7@A")]))
      .toEqual([])
  })

  it("an undo of the marked event empties it", () => {
    expect(listed([...walked, retractEntry("8@A", "7@A", "7@A", true)]))
      .toEqual([])
  })

  it("a correction keeping the mark lists the correction's version", () => {
    const corrected = correctEntry("8@A", "7@A", "7@A", markedWalk("d1"))
    expect(listed([...walked, corrected])).toEqual([walkEntry("7@A#0 (8@A)")])
  })

  it("a correction to an unmarked event removes it", () => {
    const corrected = correctEntry("8@A", "7@A", "7@A", ball)
    expect(listed([...walked, corrected])).toEqual([])
  })

  it("a correction that marks a refused walk adds it", () => {
    const unmarked = boxFourLedger(...pitches("BCBBC"), walk("d1"))
    expect(listed(unmarked)).toEqual([])
    const corrected = correctEntry("8@A", "7@A", "7@A", markedWalk("d1"))
    expect(listed([...unmarked, corrected]))
      .toEqual([walkEntry("7@A#0 (8@A)")])
  })
})

describe("the state at a point around a marked event", () => {
  it("agrees with the replay's rows and with the step", () => {
    const played = replayed(walked)
    const row = played.rows[5]
    if (!Predicate.isTagged(row, ReplayOutcome.enums.Applied)) {
      return expect.unreachable("the walk was not applied")
    }
    const stepped = (count: number) => after(startOf(), ...markedFullCount
      .slice(0, count)
      .map((event, index) => at(`${String(index + 2)}@A#0`, event)))
    expect(stateAt(played, Option.some(eventRef("6@A#0"))))
      .toEqual(Result.succeed(row.before))
    expect(row.before).toEqual(stepped(5))
    expect(stateAt(played, Option.some(eventRef("7@A#0"))))
      .toEqual(Result.succeed(row.after))
    expect(row.after).toEqual(stepped(6))
  })
})
