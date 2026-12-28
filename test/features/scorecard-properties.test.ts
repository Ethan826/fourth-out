import { expect, it } from "@effect/vitest"
import { Arbitrary, Array as Arr, Match, Option, Predicate, Schema } from "effect"
import { Team } from "../../src/domain/game.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { CardElementKind, CardStanding, RowEnding } from "../../src/domain/scorecard.ts"
import type { GameState } from "../../src/domain/state.ts"
import { replay } from "../../src/features/replay.ts"
import { outsOf } from "../../src/features/resolve.ts"
import { scorecard, type Scorecard } from "../../src/features/scorecard.ts"
import { commands } from "../support/generated-decisions.ts"
import { cardEvents, cardRows } from "../support/scorecard.ts"
import { removeComment } from "../support/scorecard-comments.ts"
import {
  expectScorecardCoverage, gameWithRefusedSetup, scorecardGames, withInsertedComment,
} from "../support/scorecard-games.ts"

const elements = CardElementKind.enums
const standing = CardStanding.enums
const outcomes = ReplayOutcome.enums
const results = ReplayResult.enums
const seed = Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000 })))

const replayed = (game: Game) => {
  const played = replay(game)
  return Predicate.isTagged(played, results.Replayed)
    ? played : expect.unreachable("generated setup refused")
}

const expectedState = (game: Game) => {
  const { rows, initial } = replayed(game)
  const last = Arr.findLast(rows, (row) => Predicate.isTagged(row, outcomes.Applied))
  return Option.match(last, { onNone: () => initial, onSome: ({ after }) => after })
}

const sameScore = (left: GameState["score"], right: GameState["score"]) =>
  left[Team.enums.VisitingTeam] === right[Team.enums.VisitingTeam] &&
  left[Team.enums.HomeTeam] === right[Team.enums.HomeTeam]

const checkEvents = (game: Game, card: Scorecard) => {
  expect(cardEvents(card).map(({ ref, event }) => ({ ref, event })))
    .toEqual(game.events.map(({ ref, event }) => ({ ref, event })))
}

const checkLastScore = (game: Game, card: Scorecard) => {
  const expected = expectedState(game).score
  const scores = cardEvents(card).flatMap(({ standing: status }) =>
    Predicate.isTagged(status, standing.Applied) ? Option.toArray(status.score) : [])
  const zero = { [Team.enums.VisitingTeam]: 0, [Team.enums.HomeTeam]: 0 }
  expect(scores.at(-1)).toEqual(sameScore(expected, zero) ? undefined : expected)
}

const checkStopped = (game: Game, card: Scorecard) => {
  const { rows } = replayed(game)
  if (!rows.some(Predicate.isTagged(outcomes.Refused))) return
  const refused = cardEvents(card).filter(({ standing: status }) =>
    Predicate.isTagged(status, standing.Refused))
  expect(refused).toHaveLength(1)
  let stopped = false
  for (const element of card.elements) {
    if (stopped) {
      expect(Predicate.isTagged(element, elements.Half)).toBe(false)
      if (Predicate.isTagged(element, elements.Row)) {
        expect(element.batter).toEqual(Option.none())
        expect(element.half).toEqual(Option.none())
      }
    }
    for (const { standing: status } of cardEvents({ ...card, elements: [element] })) {
      if (stopped) {
        expect(status).toMatchObject({ _tag: standing.Unchecked })
        expect(status).not.toHaveProperty("outs")
        expect(status).not.toHaveProperty("score")
      }
      if (Predicate.isTagged(status, standing.Refused)) stopped = true
    }
  }
  expect(stopped).toBe(true)
}

const checkOpen = (game: Game, card: Scorecard) => {
  const allApplied = replayed(game).rows.every(Predicate.isTagged(outcomes.Applied))
  const ongoing = Predicate.isTagged(expectedState(game).status, GameStatusTag.enums.InProgress)
  const open = cardRows(card).filter(({ ending }) => ending === RowEnding.enums.Open)
  expect(open).toHaveLength(allApplied && ongoing ? 1 : 0)
  if (open.length > 0) expect(card.elements.at(-1)).toEqual(open[0])
}

const expectedScore = (before: GameState, after: GameState) =>
  sameScore(before.score, after.score) ? Option.none() : Option.some(after.score)

const checkReplayRows = (game: Game, card: Scorecard) => {
  const actual = cardEvents(card)
  const { rows } = replayed(game)
  expect(actual).toHaveLength(rows.length)
  rows.forEach((row, index) => {
    const event = actual[index]
    if (!event) return expect.unreachable("missing card event")
    expect(event.ref).toEqual(row.event)
    Match.valueTags(row, {
      [outcomes.Applied]: ({ before, after, resolution }) => {
        const origins = Option.getOrElse(Option.map(resolution, (each) =>
          outsOf(each.play.outcomes)), () => [])
        expect(event.standing).toMatchObject({
          _tag: standing.Applied,
          outs: origins.map((_, offset) => before.outs + offset + 1),
          score: expectedScore(before, after), resolution,
        })
      },
      [outcomes.Refused]: ({ inconsistency }) => {
        expect(event.standing).toEqual({ _tag: standing.Refused, refusal: inconsistency })
      },
      [outcomes.AfterError]: ({ refused }) => {
        expect(event.standing).toEqual({
          _tag: standing.Unchecked, stoppedBy: { _tag: outcomes.Refused, ref: refused },
        })
      },
    })
  })
}

const checkHalfOuts = (card: Scorecard) => {
  let expected = 1
  for (const element of card.elements) {
    if (Predicate.isTagged(element, elements.Half)) expected = 1
    if (!Predicate.isTagged(element, elements.Row) || Option.isNone(element.half)) continue
    const events = cardEvents({ ...card, elements: [element] })
    for (const { standing: status } of events) {
      if (!Predicate.isTagged(status, standing.Applied)) continue
      for (const out of status.outs) {
        expect(out).toBe(expected)
        expect(out).toBeLessThanOrEqual(3)
        expected += 1
      }
    }
  }
}

const checkComment = (game: Game, draw: number) => {
  const { before, after, position, inserted } = withInsertedComment(game, draw)
  expect(after.events[position]?.ref).toEqual(inserted)
  const card = scorecard(after)
  expect(cardEvents(card)[position]?.ref).toEqual(inserted)
  expect(removeComment(card, inserted)).toEqual(scorecard(before))
}

const props = [
  { name: "C4 keeps the last score", run: checkLastScore },
  { name: "C5 stops giving facts at the refusal", run: checkStopped },
  { name: "C6 has exactly the open row the game is waiting on", run: checkOpen },
  { name: "matches every replay row", run: checkReplayRows },
  { name: "numbers the outs in each known half", run: (_: Game, card: Scorecard) => { checkHalfOuts(card) } },
]

for (const { name, run } of props) {
  it.prop(name, [seed, commands], ([draw, script]) => {
    const games = scorecardGames(draw, script)
    expectScorecardCoverage(games)
    for (const game of games) run(game, scorecard(game))
  }, { arbitrary: { runs: 2 } })
}

it.prop("C1 retains all effective events including on a refused setup", [seed, commands],
  ([draw, script]) => {
    const games = scorecardGames(draw, script)
    expectScorecardCoverage(games)
    const refused = games.slice(0, 3).map(gameWithRefusedSetup)
    expect(refused).toHaveLength(3)
    for (const game of refused) {
      expect(replay(game)).toMatchObject({ _tag: results.SetupRefused })
      expect(game.setup.version).not.toEqual(game.setup.entry)
    }
    for (const game of [...games, ...refused]) checkEvents(game, scorecard(game))
  }, { arbitrary: { runs: 2 } })

it.prop("C7 returns a comment's pitches to the next line without changing other facts",
  [seed, commands], ([draw, script]) => {
    const games = scorecardGames(draw, script)
    expectScorecardCoverage(games)
    games.forEach((game, index) => { checkComment(game, draw + index) })
  }, { arbitrary: { runs: 2 } })
