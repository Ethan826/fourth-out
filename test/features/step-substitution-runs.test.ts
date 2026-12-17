import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import { BattingSlot, Half, Team } from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  BattingSlotChanged,
  PitcherMayNotReturn,
  ReentryNotAllowed,
} from "../../src/features/step.ts"
import { fieldersOf, player, slotsOf } from "../support/cards.ts"
import { ball } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId, view } from "../support/step.ts"
import {
  fielder, lineupGame, lineupSetup, substitute,
} from "../support/substitutions.ts"

import { workedLineup } from "../support/worked-lineup.ts"

const H = Team.enums.HomeTeam
const { Pitcher, LeftField, FirstBase } = FieldingPosition.enums
const relief = at("2@A#0", substitute(H, "newp", fielder(Pitcher)))
const pitch = at("5@A#0", ball)

it("a reliever with no slot keeps the DH and displaces the old pitcher", () => {
  const start = lineupGame("separate")
  const open = after(start, relief)
  expect(open.lineups[H].fielders.pitcher)
    .toEqual(Option.some(playerId("newp")))
  expect(open.lineups[H].displaced).toEqual([playerId("h10")])
  const closed = after(open, pitch)
  expect(closed.lineups[H].left).toEqual([playerId("h10")])
  expect(closed.lineups[H].designatedHitterStatus)
    .toBe(DesignatedHitterStatus.enums.Active)
  expect(view(closed).count).toBe("1-0")
})

it("a displaced pitcher can move until the next pitch", () => {
  const start = lineupGame("separate")
  const leftward = at("3@A#0", substitute(H, "h10", fielder(LeftField), 6))
  const dh = at("4@A#0", substitute(H, "h9", fielder(Pitcher), 9))
  const displaced = after(start, relief)
  const moved = after(displaced, leftward)
  const movedFirst = after(start, leftward, relief)
  for (const open of [moved, movedFirst]) {
    expect(open.lineups[H].designatedHitterStatus)
      .toBe(DesignatedHitterStatus.enums.Ended)
    expect(open.lineups[H].slots[5]).toBe("h10")
  }
  const repaired = after(moved, dh, pitch)
  const reversed = after(movedFirst, dh, pitch)
  const { left, ...repairedLineup } = repaired.lineups[H]
  const { left: reversedLeft, ...reversedLineup } = reversed.lineups[H]
  expect(repairedLineup).toEqual(reversedLineup)
  expect(new Set(left)).toEqual(new Set(reversedLeft))
  expect(repaired.lineups[H].fielders.leftField)
    .toEqual(Option.some(playerId("h10")))
  expect(repaired.lineups[H].designatedHitterStatus)
    .toBe(DesignatedHitterStatus.enums.Ended)
  refuses(after(displaced, pitch), leftward, new ReentryNotAllowed({
    event: leftward.ref, team: H, player: playerId("h10"),
  }))
})

it("a fielder going to the mound ends the DH role", () => {
  const start = lineupGame("separate")
  const mound = at("2@A#0", substitute(H, "h2", fielder(Pitcher), 2))
  const first = at("3@A#0", substitute(H, "h9", fielder(FirstBase), 9))
  const open = after(start, mound)
  expect(open.lineups[H].designatedHitterStatus)
    .toBe(DesignatedHitterStatus.enums.Ended)
  expect(open.lineups[H].fielders.firstBase).toEqual(Option.none())
  expect(after(open, first, pitch).lineups[H].fielders.firstBase)
    .toEqual(Option.some(playerId("h9")))
})

it("a starter replaced at pitcher can stay at DH but cannot return", () => {
  const start = lineupGame("pitcherAsHitter")
  const replaced = after(start, relief, pitch)
  expect(replaced.lineups[H].slots[8]).toBe("h9")
  const returns = at("6@A#0", substitute(H, "h9", fielder(Pitcher), 9))
  refuses(replaced, returns, new PitcherMayNotReturn({
    event: returns.ref, team: H, player: playerId("h9"),
  }))
})

it("section 7.8: the double switch applies and the swap is refused", () => {
  const V = Team.enums.VisitingTeam
  const lineup = lineupSetup("none")
  const visitors = {
    slots: slotsOf(["s", "t", "c", "f", "l1", "tf", "cf", "rf", "p1"]
      .map((id) => player(id))),
    fielders: fieldersOf(["p1", "c", "f", "t", "tf", "s", "l1", "cf", "rf"]
      .map((id) => player(id))),
  }
  const setup = { ...lineup, lineups: { ...lineup.lineups, [V]: visitors } }
  const game = workedLineup(setup, { half: Half.enums.Bottom })
  const newPitcher = at("2@A#0", substitute(V, "p2", fielder(Pitcher), 5))
  const newLeft = at("3@A#0", substitute(V, "l2", fielder(LeftField), 9))
  const first = game.apply(newPitcher)
  expect(first.lineups[V].slots[4]).toBe("p2")
  expect(first.lineups[V].fielders.leftField)
    .toEqual(Option.some(playerId("l1")))
  const second = game.apply(newLeft)
  expect(second.lineups[V].slots[8]).toBe("l2")
  expect(second.lineups[V].fielders.leftField)
    .toEqual(Option.some(playerId("l2")))
  expect(game.apply(pitch).lineups[V].left).toEqual([
    playerId("l1"), playerId("p1"),
  ])
  const swaps: ReadonlyArray<
    readonly [string, FieldingPosition, number, number]
  > = [
    ["s", FieldingPosition.enums.Shortstop, 1, 2],
    ["t", FieldingPosition.enums.SecondBase, 2, 1],
  ]
  const swapGame = workedLineup(setup, { half: Half.enums.Bottom })
  for (const [id, position, held, named] of swaps) {
    const swap = at("2@A#0", substitute(V, id, fielder(position), named))
    swapGame.refuse(swap, new BattingSlotChanged({
      event: swap.ref, team: V, player: playerId(id),
      held, named: BattingSlot.makeOption(named),
    }))
  }
})
