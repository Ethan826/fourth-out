import { expect, it } from "@effect/vitest"
import { GameStatusTag, GameEndReason } from "../../src/domain/game-status.ts"
import { checkFile } from "../../tools/chadwick/report.ts"
import { fixture } from "./game-fixture.ts"
import { csv, row } from "./fixtures.ts"

const regulationGame = (finish = true) => {
  const early = fixture()
  const lines = early.events.split("\n").slice(0, -2)
  const rows = early.rows.slice(0, -2)
  const halves: ReadonlyArray<readonly [string, string, ...Array<string>]> = [
    ["5", "1", "h5", "h6", "h7"],
    ["6", "0", "v8", "v9", "v1"],
    ["6", "1", "h8", "h9", "h10"],
    ["7", "0", "v2", "v3", "v4"],
    ["7", "1", "h2", "h3", "h4"],
    ["8", "0", "v5", "v6", "v7"],
    ["8", "1", "h5", "h6", "h7"],
    ["9", "0", "v8", "v9", ...(finish ? ["v1"] : [])],
  ]
  for (const [inning, side, ...batters] of halves) {
    for (const [outs, batter] of batters.entries()) {
      lines.push(["play", inning, side, batter, "??", "", "8"].join(","))
      rows.push(row({
        EVENT_ID: String(rows.length + 1), INN_CT: inning,
        BAT_HOME_ID: side, BAT_ID: batter, OUTS_CT: String(outs),
        HOME_SCORE_CT: "1", PIT_ID: side === "0" ? "h10" : "v1",
        POS2_FLD_ID: side === "0" ? "h2" : "v2",
      }))
    }
  }
  return { events: lines.join("\n"), csv: csv(rows.map((each, index) =>
    index === rows.length - 1 ? { ...each, GAME_END_FL: "T" } : each)) }
}

it("agrees when the home lead ends the game after the top of the ninth", () => {
  const game = regulationGame()
  const result = checkFile(game.events, game.csv, 2023)[0]
  expect(result).toMatchObject({
    kind: "agrees", unexamined: 0,
    derived: { status: { _tag: GameStatusTag.enums.GameEnded,
      reason: GameEndReason.enums.Regulation } },
  })
  expect(result?.counts.inferredGameCalled).toBeUndefined()
})

it("reports an unfinished regulation game without inferring a call", () => {
  const game = regulationGame(false)
  const result = checkFile(game.events, game.csv, 2023)[0]
  expect(result).toMatchObject({
    kind: "differs:gameFinished", unexamined: 0,
    stated: { GAME_END_FL: "T", INN_CT: "9", OUTS_CT: "1" },
    derived: { status: { _tag: GameStatusTag.enums.InProgress } },
  })
  expect(result?.counts.inferredGameCalled).toBeUndefined()
})
