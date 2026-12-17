import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { GameEventKind } from "../../src/domain/events.ts"
import { IllegalLineupReason, Team } from "../../src/domain/game.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import { DefenseIncomplete, LineupInconsistent, step }
  from "../../src/features/step.ts"
import { pickoffThrowControl } from "../support/controls.ts"
import { ball, onPitch, passedBall, strikeout } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId } from "../support/step.ts"
import { fielder, lineupGame, substitute } from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const V = Team.enums.VisitingTeam
const { FirstBase, LeftField, Pitcher, Shortstop } = FieldingPosition.enums
const K = GameEventKind.enums
const startsPlay = [
  { kind: K.Pitch, event: ball },
  { kind: K.PickoffThrow, event: pickoffThrowControl },
  { kind: K.RunnerPlay, event: onPitch([passedBall]) },
  { kind: K.BatterPlay, event: strikeout("wrong") },
]
const pinch = at("1@A#0", substitute(V, "PH", {
  _tag: SubstitutionRoleTag.enums.PinchHitter,
}, 1))

it.each(startsPlay)(
  "checks all vacancies before scoring $kind", ({ event }) => {
    const start = lineupGame("none")
    const moves = after(
      start,
      pinch,
      at("2@A#0", substitute(H, "h2", fielder(Shortstop), 2)),
      at("3@A#0", substitute(H, "h6", fielder(Pitcher), 6)),
    )
    const pending = at("4@A#0", event)
    refuses(moves, pending, new DefenseIncomplete({
      event: pending.ref, team: H, positions: [FirstBase, LeftField],
    }))
  },
)

it.each(startsPlay)(
  "checks the lineup relation before scoring $kind", ({ event }) => {
    const start = lineupGame("none")
    const change = at("2@A#0", substitute(H, "newp", fielder(Pitcher)))
    const before = after(start, pinch, change)
    const pending = at("4@A#0", event)
    refuses(before, pending, new LineupInconsistent({
      event: pending.ref, team: H,
      reason: IllegalLineupReason.enums.BattersAreNotFielders,
    }))
  },
)

it("checks the lineup relation with the DH role still active", () => {
  const start = lineupGame("separate")
  const change = at("2@A#0", substitute(H, "new1b", fielder(FirstBase), 1))
  const before = after(start, change)
  const first = at("3@A#0", ball)
  expect(step(before, first)).toEqual(Result.fail(new LineupInconsistent({
    event: first.ref, team: H,
    reason: IllegalLineupReason.enums.BattingAndFieldingDiffer,
  })))
})

it("a former DH who loses his slot keeps his fielding position", () => {
  const start = lineupGame("separate")
  const moves = at("2@A#0", substitute(H, "h9", fielder(LeftField), 9))
  const reliever = at("3@A#0", substitute(H, "newp", fielder(Pitcher), 9))
  const before = after(start, moves, reliever)
  expect(before.lineups[H].fielders.leftField)
    .toEqual(Option.some(playerId("h9")))
  const first = at("4@A#0", ball)
  expect(step(before, first)).toEqual(Result.fail(new LineupInconsistent({
    event: first.ref, team: H,
    reason: IllegalLineupReason.enums.BattersAreNotFielders,
  })))
})
