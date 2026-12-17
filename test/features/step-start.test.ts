// `start` reads a setup's lineups and a card's fielders by the declared
// keys only (coordinator ruling R6): an undeclared key, whether it holds
// null or a real player, changes neither the verdict nor the state. Each
// setup is built by structural typing, with no cast, as a caller could.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import type { EffectiveSetup } from "../../src/domain/effective.ts"
import { Team, type GameSetup, type Lineup } from "../../src/domain/game.ts"
import { start } from "../../src/features/step.ts"
import { fixtureGame, ref } from "../support/ledger.ts"
import { playerId, setupOf } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

/** The setup of section 13, decoded. */
const setup = setupOf(boxFourSetup)

/** A setup as `start` takes it, at `1@A`. */
const effective = (game: GameSetup): EffectiveSetup<GameSetup> => ({
  game: fixtureGame,
  entry: ref("1@A"),
  version: ref("1@A"),
  setup: game,
  versions: [ref("1@A")],
})

/** Detroit's card, with `fielders` given. */
const visitorsWith = (fielders: Lineup["fielders"]): Lineup => ({
  ...setup.lineups[Team.enums.VisitingTeam],
  fielders,
})

/** The setup with these lineups. */
const withLineups = (lineups: GameSetup["lineups"]): GameSetup => ({
  ...setup,
  lineups,
})

/** The setup with Detroit's fielders replaced. */
const withVisitingFielders = (fielders: Lineup["fielders"]): GameSetup =>
  withLineups({
    ...setup.lineups,
    [Team.enums.VisitingTeam]: visitorsWith(fielders),
  })

/** Baltimore's pitcher, who is not on Detroit's card. */
const stranger = { ...setup.lineups[Team.enums.HomeTeam].fielders.pitcher }

/** D7, Detroit's designated hitter, who fields at no position. */
const designated = { id: playerId("d7"), name: "D7" }

describe("start reads only the declared keys (ruling R6)", () => {
  it("ignores an undeclared null key on the lineups", () => {
    const lineups = { ...setup.lineups, annotation: null }
    const game = withLineups(lineups)
    expect(start(effective(game))).toEqual(start(effective(setup)))
  })

  it("ignores an undeclared null key on a card's fielders", () => {
    const fielders = {
      ...setup.lineups[Team.enums.VisitingTeam].fielders,
      annotation: null,
    }
    const game = withVisitingFielders(fielders)
    expect(start(effective(game))).toEqual(start(effective(setup)))
  })

  it("ignores an undeclared lineup that holds a real card", () => {
    const lineups = {
      ...setup.lineups,
      neutral: setup.lineups[Team.enums.HomeTeam],
    }
    const game = withLineups(lineups)
    expect(start(effective(game))).toEqual(start(effective(setup)))
  })

  it("ignores an undeclared fielder who is a real player", () => {
    const fielders = {
      ...setup.lineups[Team.enums.VisitingTeam].fielders,
      designatedHitter: stranger,
    }
    const game = withVisitingFielders(fielders)
    const started = start(effective(game))
    expect(Result.isSuccess(started)).toBe(true)
    expect(started).toEqual(start(effective(setup)))
  })

  it("ignores an undeclared fielder who is the card's own hitter", () => {
    const fielders = {
      ...setup.lineups[Team.enums.VisitingTeam].fielders,
      designatedHitter: designated,
    }
    const game = withVisitingFielders(fielders)
    const started = start(effective(game))
    expect(Result.isSuccess(started)).toBe(true)
    expect(started).toEqual(start(effective(setup)))
  })
})
