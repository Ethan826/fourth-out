// The export projection of a game with a marked event (T06g ruling 6):
// until the file can name a divergence (T09h), every applied marked
// event, whatever its kind, is left out with `notInSubset`, and the
// export is incomplete. Unmarked, the same games are refused for export,
// as before, since replay refuses the event the mark would have answered.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  ExportOfInconsistentGame, projectForExport,
} from "../../src/features/export.ts"
import {
  boxFourLedger, continued, markedWalk, pitches, reentry,
} from "../support/divergence.ts"
import { appended, setupEntry } from "../support/encoded.ts"
import { header, incomplete, projected } from "../support/export.ts"
import { ball, walk } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import {
  fielder, lineupSetup, substitute,
} from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const { CenterField } = FieldingPosition.enums

/** A game on the section 7.8 cards: h7 replaced, then back in slot 7. */
const lineupLedger = (
  back: EncodedGameEvent,
): ReadonlyArray<EncodedGameEntry> => [
  setupEntry("1@A", lineupSetup("none")),
  ...appended("1@A", 2, [
    substitute(H, "x7", fielder(CenterField), 7), ball, back, ball,
  ]),
]

/** The left-out entry of a reference with `notInSubset`. */
const notInSubset = (text: string) =>
  ({ event: eventRef(text), reason: LeftOutReason.enums.NotInSubset })

/** The export's refusal of a ledger whose replay refuses at a reference. */
const refusedAt = (
  ledger: ReadonlyArray<EncodedGameEntry>, text: string,
) => {
  expect(projectForExport(gameOf(ledger), header)).toEqual(Result.fail(
    new ExportOfInconsistentGame({ refused: eventRef(text) }),
  ))
}

describe("a marked event is left out of the export", () => {
  it("a marked batter play", () => {
    const result = projected(
      boxFourLedger(...pitches("BCBBC"), markedWalk("d1")))
    expect(result.projection.leftOut).toContainEqual(notInSubset("7@A#0"))
    incomplete(result)
    refusedAt(boxFourLedger(...pitches("BCBBC"), walk("d1")), "7@A#0")
  })

  it("a marked pitch", () => {
    const result = projected(boxFourLedger(
      ...pitches("BSBBCFB"), continued("B", 3, 2), walk("d1")))
    expect(result.projection.leftOut).toContainEqual(notInSubset("9@A#0"))
    incomplete(result)
    refusedAt(boxFourLedger(...pitches("BSBBCFBB"), walk("d1")), "9@A#0")
  })

  it("a marked substitution", () => {
    const back = reentry(H, "h7", fielder(CenterField), 7)
    const result = projected(lineupLedger(back))
    expect(result.projection.leftOut).toContainEqual(notInSubset("4@A#0"))
    incomplete(result)
    refusedAt(
      lineupLedger(substitute(H, "h7", fielder(CenterField), 7)), "4@A#0")
  })
})
