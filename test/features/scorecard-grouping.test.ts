import { expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import { CardElementKind, CardStanding, RowEnding } from "../../src/domain/scorecard.ts"
import { scorecard } from "../../src/features/scorecard.ts"
import { PitchAfterPlateAppearanceEnded } from "../../src/features/step.ts"
import { appended, recordEntry, setupEntry } from "../support/encoded.ts"
import {
  ball, comment, foul, observed, out, override, play, strikeout,
  throwTo, thrown,
} from "../support/plays.ts"
import { cardEvents, cardRows, renderCard, scorecardGame } from "../support/scorecard.ts"
import { caughtGame, doublePlayGame, walkOffGame } from "../support/scorecard-examples.ts"
import { eventRef, playerId, typed } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { boxFour } from "../support/worked/section-13-1.ts"
import { onDeviceA } from "../support/worked/section-13-3.ts"
import { flyOutCorrection } from "../support/worked/section-13-4.ts"
import { calledForWeather, prefixA } from "../support/worked/section-13-8.ts"
import { afterRetraction } from "../support/worked/section-13-11.ts"
import { lineupSetup } from "../support/substitutions.ts"
import { extraHalfStrikeouts } from "../support/export-games.ts"

const kinds = GameEventKind.enums
const elements = CardElementKind.enums
const endings = RowEnding.enums
const standing = CardStanding.enums
const top = { inning: 1, half: Half.enums.Top }
const bottom = { inning: 1, half: Half.enums.Bottom }
const oneHalf = ["d1", "d2", "d3"].map((id) => strikeout(id))

const lineRefs = <Setup, Refusal>(
  { pitches, event }: import("../../src/domain/scorecard.ts").CardLine<Setup, Refusal>,
) => ({ pitches: pitches.map(({ ref }) => ref), event: Option.map(event, ({ ref }) => ref) })

it("puts box 4's pitches on the exact passed-ball and intentional-walk lines", () => {
  const rows = cardRows(scorecard(gameOf(boxFour)))
  const murray = rows.find(({ batter }) => Option.contains(batter, playerId("murre001")))
  expect(murray?.lines.map(lineRefs)).toEqual([
    { pitches: [eventRef("8@A#0")], event: Option.some(eventRef("8@A#1")) },
    { pitches: [eventRef("9@A#0"), eventRef("9@A#1"), eventRef("9@A#2")],
      event: Option.some(eventRef("9@A#3")) },
  ])
})

it("numbers both outs of a double play and the caught stealing ending a half", () => {
  const doubleOut = cardEvents(scorecard(doublePlayGame()))
    .find(({ standing: status }) => Predicate.isTagged(status, standing.Applied) &&
      status.outs.length === 2)
  expect(doubleOut?.standing).toMatchObject({ _tag: standing.Applied, outs: [1, 2] })
  const caught = cardRows(scorecard(caughtGame())).find(({ ending }) => ending === endings.CutShort)
  expect(caught?.lines[0]?.event).toMatchObject(Option.some({
    standing: { _tag: standing.Applied, outs: [3] },
  }))
})

it("keeps the three held pitches in section 13.3 on a last line without an event", () => {
  const card = scorecard(gameOf(onDeviceA))
  const [row] = cardRows(card)
  expect(row?.ending).toBe(endings.Open)
  expect(row?.lines.map(lineRefs)).toEqual([{
    pitches: [eventRef("2@A#0"), eventRef("3@A#0"), eventRef("4@A#0 (5@A)")],
    event: Option.none(),
  }])
})

it("opens a known row at an observed count", () => {
  const card = scorecard(scorecardGame([observed(1, 2)]))
  expect(card.elements).toMatchObject([
    { _tag: elements.Half, ...top },
    { _tag: elements.Row, batter: Option.some(playerId("d1")), half: Option.some(top),
      ending: endings.Open, lines: [{ pitches: [], event: Option.some({
        ref: eventRef("2@A#0"), event: typed(observed(1, 2)),
      }) }] },
  ])
})

it("holds a pickoff throw with its reference and standing until a line event", () => {
  const card = scorecard(scorecardGame([throwTo(Base.enums.First), comment("runner back")]))
  expect(cardRows(card)[0]?.lines).toMatchObject([{
    pitches: [{
      ref: eventRef("2@A#0"), event: typed(throwTo(Base.enums.First)),
      standing: { _tag: standing.Applied },
    }],
    event: Option.some({ ref: eventRef("3@A#0") }),
  }])
})

it("retains a refused pitch and the unchecked pitch and throw on the last held line", () => {
  const card = scorecard(scorecardGame([
    thrown(PitchOutcome.enums.InPlay), ball, ball, throwTo(Base.enums.First),
  ]))
  const refused = eventRef("3@A#0")
  const held = cardRows(card)[0]?.lines[0]
  expect(held?.event).toEqual(Option.none())
  expect(held?.pitches.map(({ ref, standing: status }) => [ref, status])).toMatchObject([
    [eventRef("2@A#0"), { _tag: standing.Applied }],
    [refused, { _tag: standing.Refused }],
    ...["4@A#0", "5@A#0"].map((ref) => [eventRef(ref), {
      _tag: standing.Unchecked, stoppedBy: { _tag: ReplayOutcome.enums.Refused, ref: refused },
    }]),
  ])
  const status = held?.pitches[1]?.standing
  if (!Predicate.isTagged(status, standing.Refused)) return expect.unreachable("pitch applied")
  expect(status.refusal).toBeInstanceOf(PitchAfterPlateAppearanceEnded)
})

it("shows only the effective version of a correction and skips a retracted play", () => {
  const corrected = cardEvents(scorecard(gameOf(flyOutCorrection)))
  expect(corrected.filter(({ ref }) => ref.entry.counter === 7)).toMatchObject([
    { ref: eventRef("7@A#0 (10@A)"), event: { result: BatterResult.enums.FieldedOut } },
  ])
  expect(cardEvents(scorecard(gameOf(afterRetraction))).map(({ ref }) => ref))
    .toEqual([eventRef("3@A#0")])
})

it("ends the card on the walk-off, with the pinch runner as a note", () => {
  const card = scorecard(walkOffGame())
  expect(card.elements.slice(-2)).toMatchObject([
    { _tag: elements.Note, event: { event: { _tag: kinds.Substitution } } },
    { _tag: elements.Row, ending: endings.Completed, lines: [{
      event: Option.some({ event: { result: BatterResult.enums.HomeRun },
        standing: { score: Option.some({ [Team.enums.VisitingTeam]: 1, [Team.enums.HomeTeam]: 2 }) } }),
    }] },
  ])
})

it("puts a call between halves just below the last out", () => {
  const card = scorecard(gameOf(prefixA))
  expect(card.elements.slice(-2)).toMatchObject([
    { _tag: elements.Row, ending: endings.Completed },
    { _tag: elements.Note, event: { event: typed(calledForWeather), standing: { _tag: standing.Applied } } },
  ])
})

it("ends the ongoing row when a call is applied mid-at-bat", () => {
  const card = scorecard(gameOf([
    ...prefixA.slice(0, -1), recordEntry("33@A", "32@A", "32@A", ball, calledForWeather),
  ]))
  expect(card.elements.at(-1)).toMatchObject({
    _tag: elements.Row, ending: endings.CutShort,
    lines: [{ pitches: [{ event: typed(ball) }],
      event: Option.some({ event: typed(calledForWeather), standing: { _tag: standing.Applied } }) }],
  })
})

const foulError = (batter: string) => play(BatterResult.enums.FoulFlyError, batter)

it("keeps a foul-fly error in the at-bat that later ends", () => {
  const rows = cardRows(scorecard(scorecardGame([foul, foulError("d1"), strikeout("d1")])))
  expect(rows[0]?.lines).toHaveLength(2)
})

it("leaves the foul-fly error on an open row when it is the last event", () => {
  const rows = cardRows(scorecard(scorecardGame([foul, foulError("d1")])))
  expect(rows).toMatchObject([{ batter: Option.some(playerId("d1")), ending: endings.Open }])
})

it("keeps a dropped foul fly after a refusal with the result that closes its row", () => {
  const rows = cardRows(scorecard(scorecardGame([
    thrown(PitchOutcome.enums.HitBatter), ball, foulError("d1"), strikeout("d1"),
  ])))
  expect(rows).toMatchObject([{ ending: endings.Unknown }])
  expect(rows[0]?.lines.map(lineRefs)).toEqual([
    { pitches: [eventRef("2@A#0"), eventRef("3@A#0")], event: Option.some(eventRef("4@A#0")) },
    { pitches: [], event: Option.some(eventRef("5@A#0")) },
  ])
})

it("cuts the row short when a foul-fly error records the third out on the bases", () => {
  const game = scorecardGame([
    strikeout("d1"), strikeout("d2"), play(BatterResult.enums.Single, "d3"),
    play(BatterResult.enums.FoulFlyError, "d4", {
      runners: { [Base.enums.First]: out(Base.enums.Second) },
    }),
  ])
  expect(cardRows(scorecard(game)).slice(-2)).toMatchObject([
    { batter: Option.some(playerId("d4")), ending: endings.CutShort, lines: [{
      event: Option.some({ standing: { _tag: standing.Applied, outs: [3] } }),
    }] },
    { half: Option.some(bottom), ending: endings.Open },
  ])
})

it("places comments across a half break and after the game", () => {
  const starts = scorecard(scorecardGame([...oneHalf, comment("above"), ball, comment("below")]))
  expect(starts.elements.slice(-3)).toMatchObject([
    { _tag: elements.Note, event: { event: typed(comment("above")) } },
    { _tag: elements.Half, ...bottom },
    { _tag: elements.Row, lines: [{ event: Option.some({ event: typed(comment("below")) }) }] },
  ])
  const ended = scorecard(gameOf([...prefixA, recordEntry("34@A", "33@A", "33@A", comment("done"))]))
  expect(ended.elements.at(-1)).toMatchObject({
    _tag: elements.Note, event: { event: typed(comment("done")), standing: { _tag: standing.Applied } },
  })
})

it("makes a placed-runner choice and a pitcher responsibility override notes", () => {
  const lineup = lineupSetup("none", "none")
  const placed = { _tag: kinds.PlacedRunner, player: "v8" }
  const game = gameOf([setupEntry("1@A", lineup),
    ...appended("1@A", 2, [...extraHalfStrikeouts(), placed])])
  expect(scorecard(game).elements.at(-2)).toMatchObject({
    _tag: elements.Note, event: { event: typed(placed), standing: { _tag: standing.Applied } },
  })
  const charge = override(Base.enums.First, "different")
  expect(scorecard(scorecardGame([play(BatterResult.enums.Single, "d1"), charge])).elements.at(-2))
    .toMatchObject({ _tag: elements.Note, event: { event: typed(charge), standing: { _tag: standing.Applied } } })
})

it("shows the heading and the batter due for an empty game", () => {
  expect(renderCard(scorecard(scorecardGame([])))).toBe("--- top 1\nD1 (at bat)")
})

it("puts the only comment before the heading and empty row", () => {
  expect(renderCard(scorecard(scorecardGame([comment("ready")]))))
    .toBe('  "ready"\n--- top 1\nD1 (at bat)')
})

it("opens a known row at the refused first action of a half", () => {
  const card = scorecard(scorecardGame([...oneHalf, strikeout("d4")]))
  expect(card.elements.slice(-2)).toMatchObject([
    { _tag: elements.Half, ...bottom },
    { _tag: elements.Row, half: Option.some(bottom), batter: Option.some(playerId("bumba001")),
      ending: endings.Unknown, lines: [{ event: Option.some({ standing: { _tag: standing.Refused } }) }] },
  ])
})
