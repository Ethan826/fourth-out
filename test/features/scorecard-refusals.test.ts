import { expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { Half } from "../../src/domain/game.ts"
import { ReplayResult } from "../../src/domain/replay.ts"
import { CardElementKind, CardStanding, RowEnding } from "../../src/domain/scorecard.ts"
import { replay } from "../../src/features/replay.ts"
import { scorecard } from "../../src/features/scorecard.ts"
import { EventAfterGameEnded } from "../../src/features/step.ts"
import { correctEntry, recordEntry } from "../support/encoded.ts"
import { ball, comment, strikeout } from "../support/plays.ts"
import { cardEvents, cardRows, scorecardGame } from "../support/scorecard.ts"
import { refusedSetupCorrection } from "../support/scorecard-setups.ts"
import { eventRef, playerId } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { calledForWeather, prefixA } from "../support/worked/section-13-8.ts"
import { setupOneA } from "../support/worked/setup.ts"

const elements = CardElementKind.enums
const endings = RowEnding.enums
const standing = CardStanding.enums
const top = { inning: 1, half: Half.enums.Top }

it("keeps every event unchecked when the effective setup is refused", () => {
  const game = gameOf([
    setupOneA, recordEntry("2@A", "1@A", "1@A", comment("start"), ball, strikeout("d1"), ball),
    refusedSetupCorrection("3@A", "2@A"),
  ])
  const played = replay(game)
  if (!Predicate.isTagged(played, ReplayResult.enums.SetupRefused)) {
    return expect.unreachable("fixture setup applied")
  }
  const card = scorecard(game)
  expect(card.setupRefusal).toEqual(Option.some(played.refusal))
  expect(card.elements).toMatchObject([
    { _tag: elements.Note },
    { _tag: elements.Row, batter: Option.none(), half: Option.none(), ending: endings.Unknown },
    { _tag: elements.Row, batter: Option.none(), half: Option.none(), ending: endings.Unknown },
  ])
  expect(cardEvents(card)).toEqual(game.events.map(({ ref, event }) => ({
    ref, event, standing: { _tag: standing.Unchecked, stoppedBy: {
      _tag: ReplayResult.enums.SetupRefused, refusal: played.refusal,
    } },
  })))
})

it.each([ball, strikeout("d7")])("opens no known half or batter after an early end", (event) => {
  const game = gameOf([
    ...prefixA.slice(0, -1),
    recordEntry("33@A", "32@A", "32@A", ball),
    recordEntry("34@A", "33@A", "33@A", event),
    correctEntry("35@A", "34@A", "33@A", calledForWeather),
  ])
  const card = scorecard(game)
  expect(card.elements.slice(-2)).toMatchObject([
    { _tag: elements.Note, event: { ref: eventRef("33@A#0 (35@A)"), standing: { _tag: standing.Applied } } },
    { _tag: elements.Row, half: Option.none(), batter: Option.none(), ending: endings.Unknown },
  ])
  expect(cardEvents(card).at(-1)?.standing).toEqual({
    _tag: standing.Refused, refusal: new EventAfterGameEnded({ event: eventRef("34@A#0") }),
  })
})

it("closes a refused batter play's row and opens one at the next pitch", () => {
  const card = scorecard(scorecardGame([strikeout("d2"), ball]))
  expect(cardRows(card)).toMatchObject([
    { batter: Option.some(playerId("d1")), half: Option.some(top), ending: endings.Unknown,
      lines: [{ event: Option.some({ standing: { _tag: standing.Refused } }) }] },
    { batter: Option.none(), half: Option.none(), ending: endings.Unknown,
      lines: [{ pitches: [{ standing: { _tag: standing.Unchecked } }], event: Option.none() }] },
  ])
})

it("keeps the batter and half from before the refusal on the same row", () => {
  const card = scorecard(scorecardGame([ball, strikeout("d2")]))
  expect(cardRows(card)).toMatchObject([
    { batter: Option.some(playerId("d1")), half: Option.some(top), ending: endings.Unknown,
      lines: [{ pitches: [{ standing: { _tag: standing.Applied } }],
        event: Option.some({ standing: { _tag: standing.Refused } }) }] },
  ])
})
