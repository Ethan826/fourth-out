import { expect, it } from "@effect/vitest"
import { Equal, HashMap, Option, Predicate } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { CardChangeKind, CardElementKind, CardStanding } from "../../src/domain/scorecard.ts"
import { scorecard } from "../../src/features/scorecard.ts"
import {
  continued, markedStrikeout, markedWalk, pitches, reentry,
} from "../support/divergence.ts"
import { appended, correctEntry, recordEntry, setupEntry } from "../support/encoded.ts"
import { ball, override, play, strikeout } from "../support/plays.ts"
import { cardEvents, cardRows, scorecardGame } from "../support/scorecard.ts"
import { changesGame, positionGame } from "../support/scorecard-examples.ts"
import { playerId, typed } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { fielder, lineupSetup, substitute } from "../support/substitutions.ts"
import { boxFour } from "../support/worked/section-13-1.ts"
import { pitchingChange } from "../support/worked/section-13-5.ts"
import { boxFourSetup, setupOneA } from "../support/worked/setup.ts"

const { VisitingTeam, HomeTeam } = Team.enums
const { Pitcher, LeftField, CenterField, RightField } = FieldingPosition.enums
const kinds = GameEventKind.enums
const standing = CardStanding.enums
const changes = CardChangeKind.enums
const elements = CardElementKind.enums

const entered = (outgoing: string) =>
  ({ _tag: changes.Entered, outgoing: Option.some(playerId(outgoing)) })

const appliedChanges = (game: ReturnType<typeof scorecardGame>) =>
  cardEvents(scorecard(game)).flatMap(({ standing: result }) =>
    Predicate.isTagged(result, standing.Applied) ? Option.toArray(result.change) : [])

it("makes the new pitcher a line in Ripken's row, or a note before the first pitch", () => {
  const mid = cardRows(scorecard(gameOf(pitchingChange))).find(({ batter }) =>
    Option.contains(batter, playerId("ripkc001")))
  expect(mid?.lines).toMatchObject([
    { pitches: [{ event: typed(ball) }, { event: typed(ball) }], event: Option.some({
      event: { _tag: kinds.Substitution }, standing: { change: Option.some(entered("morrj001")) },
    }) },
    { pitches: [{ event: typed(ball) }, { event: typed(ball) }],
      event: Option.some({ event: { result: BatterResult.enums.Walk } }) },
  ])
  const change = substitute(VisitingTeam, "r1", fielder(Pitcher))
  const before = scorecard(gameOf([...boxFour, recordEntry("10@A", "9@A", "9@A", change, ball)]))
  expect(before.elements.slice(-2)).toMatchObject([
    { _tag: elements.Note, event: { event: typed(change), standing: { change: Option.some(entered("morrj001")) } } },
    { _tag: elements.Row, batter: Option.some(playerId("ripkc001")) },
  ])
})

it("reports the batting-slot player, pitcher, and former positions in the examples", () => {
  expect(appliedChanges(changesGame())).toEqual([
    entered("d1"), entered("bp"), { _tag: changes.Moved, from: Option.none() },
  ])
  expect(appliedChanges(positionGame())).toEqual([
    { _tag: changes.Moved, from: Option.some(RightField) }, entered("b3"),
  ])
})

it("reports no outgoing pitcher when the mound was vacant", () => {
  const game = scorecardGame([
    substitute(HomeTeam, "bp", fielder(LeftField), 3),
    substitute(HomeTeam, "relief", fielder(Pitcher)),
  ])
  expect(appliedChanges(game)).toEqual([
    entered("b3"), { _tag: changes.Entered, outgoing: Option.none() },
  ])
})

it("reports the batting-slot player for a relief pitcher who will bat", () => {
  const game = gameOf([setupEntry("1@A", lineupSetup("none")),
    recordEntry("2@A", "1@A", "1@A", substitute(HomeTeam, "relief", fielder(Pitcher), 9))])
  expect(appliedChanges(game)).toEqual([entered("h9")])
})

const namedRelief = (name: string): EncodedGameEvent => ({
  _tag: kinds.Substitution, team: HomeTeam, player: { id: "relief", name }, role: fielder(Pitcher),
})

it("shows who entered after a refusal without inferring who was replaced", () => {
  const change = namedRelief("R. After")
  const card = scorecard(scorecardGame([strikeout("d2"), change]))
  expect(cardEvents(card).at(-1)).toMatchObject({
    event: typed(change), standing: { _tag: standing.Unchecked },
  })
  expect(HashMap.get(card.names, playerId("relief"))).toEqual(Option.some("R. After"))
})

it("reads a corrected name for the same identifier and leaves unnamed overrides unnamed", () => {
  const charge = override(Base.enums.First, "unnamed")
  const order = [
    setupOneA,
    recordEntry("2@A", "1@A", "1@A", namedRelief("Original")),
    recordEntry("3@A", "2@A", "2@A", play(BatterResult.enums.Single, "d1"), charge),
  ]
  const original = scorecard(gameOf(order))
  const corrected = scorecard(gameOf([...order,
    correctEntry("4@A", "3@A", "2@A", namedRelief("Corrected")),
  ]))
  expect(HashMap.get(original.names, playerId("relief"))).toEqual(Option.some("Original"))
  expect(HashMap.get(corrected.names, playerId("relief"))).toEqual(Option.some("Corrected"))
  expect(HashMap.get(corrected.names, playerId("unnamed"))).toEqual(Option.none())
})

it("uses the later name when two effective changes name the same player", () => {
  const card = scorecard(scorecardGame([namedRelief("First"), namedRelief("Later")]))
  const changes = cardEvents(card)
  expect(changes).toMatchObject([
    { standing: { _tag: standing.Applied } }, { standing: { _tag: standing.Applied } },
  ])
  expect(HashMap.get(card.names, playerId("relief"))).toEqual(Option.some("Later"))
})

it("gives the batting order precedence and names a pitcher who does not bat", () => {
  const card = boxFourSetup.lineups[VisitingTeam]
  const different = {
    ...boxFourSetup,
    lineups: { ...boxFourSetup.lineups, [VisitingTeam]: {
      ...card, fielders: { ...card.fielders, [CenterField]: { id: "d1", name: "Field spelling" } },
    } },
  }
  const { names } = scorecard(gameOf([setupEntry("1@A", different)]))
  expect(HashMap.get(names, playerId("d1"))).toEqual(Option.some("D1"))
  expect(HashMap.get(names, playerId("morrj001"))).toEqual(Option.some("Jack Morris"))
})

it("keeps the recorded divergence on each of the four kinds of marked events", () => {
  const walk = markedWalk("v1")
  const strike = markedStrikeout("v2")
  const pitch = continued("B", 0, 2)
  const returning = reentry(HomeTeam, "h7", fielder(CenterField), 7)
  const countGame = gameOf([
    setupEntry("1@A", lineupSetup("none")),
    ...appended("1@A", 2, [
      ...pitches("BCBBC"), walk, ...pitches("BC"), strike, ...pitches("SSS"), pitch,
    ]),
  ])
  const reentryGame = gameOf([
    setupEntry("1@A", lineupSetup("none")),
    ...appended("1@A", 2, [substitute(HomeTeam, "new", fielder(CenterField), 7), ball, returning]),
  ])
  const all = [countGame, reentryGame].flatMap((game) => cardEvents(scorecard(game)))
  for (const event of [walk, strike, pitch, returning]) {
    const recorded = typed(event)
    const matches = all.filter(({ event: each }) => Equal.equals(each, recorded))
    expect(matches).toMatchObject([{ event: recorded, standing: { _tag: standing.Applied } }])
  }
})
