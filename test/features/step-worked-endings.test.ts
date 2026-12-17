import { assert, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import {
  EventAfterGameEnded,
} from "../../src/domain/ending-refusals.ts"
import { GameEventKind, type EncodedGameEvent } from
  "../../src/domain/events.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  ball, between, comment, observed, otherAdvance, override, play, throwTo,
} from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { codesOf } from "../support/resolved.ts"
import { applied, at, playerId } from "../support/step.ts"
import {
  expectRows, rowsOf, type Expected, type Row,
} from "../support/step-rows.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import { extraInning } from "../support/worked/section-13-6.ts"
import { calledForWeather } from "../support/worked/section-13-8.ts"
import { baltimoreOrder, detroitOrder } from "../support/worked/setup.ts"

const { Second } = Base.enums
const K = GameEventKind.enums
const doneAt = (row: Row | undefined) =>
  row !== undefined && Result.isSuccess(row.result)
    ? row.result.success : assert.fail("expected applied row")

const scorelessRow = (index: number): Expected => {
  const half = Math.floor((index + 1) / 3)
  const outs = (index + 1) % 3
  const top = half % 2 === 0
  const inning = Math.floor(half / 2) + 1
  const order = top ? detroitOrder : baltimoreOrder
  const due = order[((inning - 1) * 3 + outs) % 9] ?? ""
  return [
    `${String(index + 2)}@A#0`, `${top ? "T" : "B"}${String(inning)}`,
    outs, "- - -", "0-0", due, "0-0",
  ]
}

it("plays every row of section 13.6 through the extra-inning home run", () => {
  const rows = rowsOf(extraInning)
  expectRows(rows, [
    ...Array.from({ length: 53 }, (_, index) => scorelessRow(index)),
    ["55@A#0", "T10", 0, "- d9 -", "0-0", "d1", "0-0"],
    ["56@A#0", "T10", 0, "d1 - -", "1-0", "d2", "0-0"],
    ["57@A#0", "T10", 1, "d1 - -", "1-0", "d3", "0-0"],
    ["58@A#0", "T10", 2, "d1 - -", "1-0", "d4", "0-0"],
    ["59@A#0", "B10", 0, "- b9 -", "1-0", "bumba001", "0-0"],
    ["60@A#0", "B10", 0, "- pr -", "1-0", "bumba001", "0-0"],
    ["61@A#0", "B10", 0, "- - -", "1-2", "b2", "0-0"],
  ])
  const placements: ReadonlyArray<readonly [number, string]> = [
    [53, "d9"], [57, "b9"], [58, "pr"],
  ]
  for (const [index, player] of placements) {
    expect(doneAt(rows[index]).after.bases[Second]).toEqual(Option.some({
      player: playerId(player),
      reachedOn: { _tag: ReachedOnTag.enums.PlacedOnBase },
      pitcher: Option.none(), catcher: Option.none(),
      responsiblePitcher: Option.none(),
    }))
  }
  for (const row of rows.slice(0, -1)) {
    expect(doneAt(row).after.status).toEqual({
      _tag: GameStatusTag.enums.InProgress,
    })
  }
  const last = doneAt(rows.at(-1))
  expect(last.after.status).toEqual({
    _tag: GameStatusTag.enums.GameEnded, reason: GameEndReason.enums.WalkOff,
  })
  expect(last.after.lineups[Team.enums.HomeTeam]).toMatchObject({
    designatedHitterStatus: DesignatedHitterStatus.enums.Active,
    left: ["b9"],
  })
  expect(codesOf(doneAt(rows[54]))).toEqual({
    [Second]: "H", [RunnerOrigin.enums.Batter]: "1",
  })
  expect(codesOf(last)).toEqual({
    [Second]: "H", [RunnerOrigin.enums.Batter]: "H",
  })
  expect(last.after.plateAppearance).toEqual({
    ...doneAt(rows[57]).after.plateAppearance,
    batter: playerId("b2"),
    batters: [{ player: playerId("b2"), count: Option.some({
      balls: 0, strikes: 0,
    }) }],
  })
  const idle = between([otherAdvance])
  const top = applied(doneAt(rows[53]).after, at("62@A#0", idle)).after
  const bottom = applied(doneAt(rows[58]).after, at("62@A#0", idle)).after
  expect(top.bases[Second]).toMatchObject(Option.some({
    pitcher: Option.some(playerId("bp")), catcher: Option.some(playerId("b7")),
  }))
  expect(bottom.bases[Second]).toMatchObject(Option.some({
    pitcher: Option.some(playerId("morrj001")),
    catcher: Option.some(playerId("d9")),
  }))
})

it("accepts only comments after the last play and keeps the fresh appearance",
  () => {
    const state = doneAt(rowsOf(extraInning).at(-1)).after
    const note = applied(state, at("62@A#0", comment("final")))
    expect(note.after).toBe(state)
    expect(note.after.plateAppearance.firstEvent).toEqual(Option.none())
    expect(note.resolution).toEqual(Option.none())
    const events: ReadonlyArray<EncodedGameEvent> = [
      ball, observed(0, 0), throwTo(Second), between([otherAdvance]),
      play(BatterResult.enums.Single, "wrong"),
      { _tag: K.BattingOrderAdjustment }, calledForWeather,
      { _tag: K.PlacedRunner, player: "d8" }, override(Second, "relief"),
      substitute(
        Team.enums.HomeTeam, "sub", fielder(FieldingPosition.enums.Pitcher),
      ),
    ]
    for (const input of events) {
      const event = at("62@A#1", input)
      refuses(state, event, new EventAfterGameEnded({ event: event.ref }))
    }
  })
