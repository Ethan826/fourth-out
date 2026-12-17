import { assert, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { PlacedRunnerNotAllowed } from "../../src/domain/ending-refusals.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import { DefenseIncomplete } from "../../src/features/step.ts"
import { slotsOf } from "../support/cards.ts"
import {
  ball, between, comment, otherAdvance, override, play, strikeout, throwTo,
  thrown,
} from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId, seeded } from "../support/step.ts"
import { fielder, lineupSetup, substitute } from "../support/substitutions.ts"
import type { GameState } from "../../src/domain/state.ts"

const { Pitcher, Catcher, FirstBase } = FieldingPosition.enums
const { Second } = Base.enums
const H = Team.enums.HomeTeam
const V = Team.enums.VisitingTeam
const openingTenth = (dual = false, inning = 9) => {
  const setup = lineupSetup("separate", dual ? "pitcherAsHitter" : "separate")
  const start = seeded({ inning, half: Half.enums.Bottom, outs: 2 }, setup)
  return after(start, at("2@A#0", strikeout(start.plateAppearance.batter)))
}
const runner = (state: GameState) =>
  Option.getOrElse(state.bases[Second], () => assert.fail("second is empty"))
const batteryOf = (state: GameState) => {
  const { pitcher, catcher } = runner(state)
  return [pitcher, catcher]
}
const field = (id: string, position: FieldingPosition, slot?: number) =>
  at("3@A#0", substitute(H, id, fielder(position), slot))

it.each([
  ball,
  thrown(PitchOutcome.enums.NoPitch),
  throwTo(Second),
  between([otherAdvance]),
  play(BatterResult.enums.Single, "v1"),
])("fixes the battery at the first field action %#", (event) => {
  const start = openingTenth()
  const first = at("5@A#0", event)
  const relief = field("relief", Pitcher)
  const newCatcher = field("newc", Catcher, 1)
  expect(batteryOf(start)).toEqual([Option.none(), Option.none()])
  expect(batteryOf(after(start, relief, newCatcher, first))).toEqual([
    Option.some(playerId("relief")), Option.some(playerId("newc")),
  ])
  expect(batteryOf(after(start, first, relief, newCatcher))).toEqual([
    Option.some(playerId("h10")), Option.some(playerId("h1")),
  ])
})

it("fixes no battery on a refused pitch, then uses the repaired defense",
  () => {
    const start = after(openingTenth(), field("h10", FirstBase, 2))
    const pitch = at("5@A#0", ball)
    refuses(start, pitch, new DefenseIncomplete({
      event: pitch.ref, team: H, positions: [Pitcher],
    }))
    expect(batteryOf(start)).toEqual([Option.none(), Option.none()])
    const repaired = after(start, field("h9", Pitcher, 9), pitch)
    expect(batteryOf(repaired)).toEqual([
      Option.some(playerId("h9")), Option.some(playerId("h1")),
    ])
  })

const choose = (player: string) =>
  at("7@A#0", { _tag: GameEventKind.enums.PlacedRunner, player })

it("can keep the pitcher running or choose the player ahead of him", () => {
  const start = openingTenth(true)
  const noted = after(start, at("4@A#0", comment("before action")))
  expect(runner(after(noted, at("5@A#0", ball))).player).toBe("v9")
  const pick = choose("v8")
  const chosen = after(after(start, at("6@A#0", override(Second, "charge"))),
    pick)
  expect(runner(chosen)).toEqual({
    player: playerId("v8"),
    reachedOn: { _tag: ReachedOnTag.enums.PlacedOnBase },
    pitcher: Option.none(), catcher: Option.none(),
    responsiblePitcher: Option.none(),
  })
  expect(chosen.lineups[V]).toEqual(start.lineups[V])
  expect(after(start, pick).plateAppearance.firstEvent)
    .toEqual(Option.some(pick.ref))
})

it("wraps the choice to slot nine when the pitcher bats first", () => {
  const setup = lineupSetup("separate")
  const card = setup.lineups[V]
  const pitcher = card.fielders[Pitcher]
  const slots = slotsOf([pitcher, ...card.slots.filter(({ id }) =>
    id !== pitcher.id)])
  const reordered = { ...setup, lineups: {
    ...setup.lineups, [V]: { ...card, slots },
  } }
  const bottom = seeded({
    inning: 9, half: Half.enums.Bottom, outs: 2, due: { [V]: 2 },
  }, reordered)
  const top = after(bottom, at("2@A#0", strikeout("h1")))
  expect(runner(top).player).toBe("v9")
  expect(runner(after(top, choose("v8"))).player).toBe("v8")
  expect(top.lineups[V].slots[0]).toBe("v9")
  expect(top.lineups[V].slots[8]).toBe("v8")
})

it("refuses choices outside the extra half, after action or for wrong players",
  () => {
    const start = openingTenth(true)
    const cases: ReadonlyArray<readonly [GameState, string]> = [
      [openingTenth(), "v8"],
      [after(start, at("5@A#0", ball)), "v8"],
      [openingTenth(true, 8), "v8"],
      [start, "v7"],
    ]
    for (const [state, player] of cases) {
      const event = choose(player)
      refuses(state, event, new PlacedRunnerNotAllowed({
        event: event.ref, player: playerId(player),
      }))
    }
  })
