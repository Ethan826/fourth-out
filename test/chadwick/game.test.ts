import { assert, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { PlayerId } from "../../src/domain/players.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import { beforeFields, firstDifference, finalFields } from
  "../../tools/chadwick/compare.ts"
import { checkGame } from "../../tools/chadwick/game.ts"
import { readGames, readRows, rowsMatch } from "../../tools/chadwick/input.ts"
import { adjustment, setupOf } from "../../tools/chadwick/records.ts"
import { beginReplay } from "../../tools/chadwick/replay.ts"
import { checkFile, report } from "../../tools/chadwick/report.ts"
import { fixture } from "./game-fixture.ts"
import { csv, row, setupText } from "./fixtures.ts"

const gameOf = (text: string) => {
  const game = readGames(text)[0]
  assert(game !== undefined)
  return game
}

const initial = () => {
  const game = gameOf(setupText())
  const setup = setupOf(game)
  assert(Result.isSuccess(setup))
  const replay = beginReplay(game.id, setup.success)
  assert(Result.isSuccess(replay))
  return replay.success.state
}

it("replays a complete synthetic event file and CSV to an early call", () => {
  const game = fixture()
  const results = checkFile(game.events, game.csv, 2023)
  expect(results).toMatchObject([{ kind: "agrees", unexamined: 0,
    counts: { "read:NP": 1, "read:sub": 1, inferredGameCalled: 1 } }])
})

it("keeps tallies for a plain play without adding a per-play line", () => {
  const game = fixture()
  const results = checkFile(game.events, game.csv, 2023)
  const result = results[0]
  assert(result !== undefined)
  expect(result.counts).toMatchObject({ "read:play": 32,
    "read:eventCode:20": 2, "read:pitchExtension": 2,
    "read:pitchItem:X": 1 })
  expect(result.uses.some((use) => use.startsWith("1/"))).toBe(false)
  expect(result.uses.some((use) => use.includes("read:mainOut=1")))
    .toBe(true)
  expect(result.uses.some((use) => use.includes("forceRemovedAtOutFalse=1")))
    .toBe(true)
  const rendered = report(results, "2023", "0.12.0")
  expect(rendered).toContain("read:eventCode:20: 2")
  const detail = rendered.split("## Plays using readings and inferences")[1]
  expect(detail).toContain("read:mainOut=1")
  expect(detail).not.toMatch(/read:(?:play|eventCode:|pitch|emptyPitches)/u)
})

it("skips and counts a pitcher handedness adjustment", () => {
  const game = fixture()
  const events = game.events.replace("play,1,0,v1,10,BX,S",
    "padj,h10,L\nplay,1,0,v1,10,BX,S")
  expect(checkFile(events, game.csv, 2023)).toMatchObject([
    { kind: "agrees", counts: { "skip:padj": 1 } },
  ])
})

it("reports the first difference from a changed destination", () => {
  const game = fixture()
  const rows = game.rows.map((each, index) => index === 0 ?
    { ...each, BAT_DEST_ID: "2" } : each)
  const result = checkFile(game.events, csv(rows), 2023)[0]
  expect(result).toMatchObject({
    kind: "differs:BASE1_RUN_ID", eventId: 2,
    stated: { BASE1_RUN_ID: "v1" },
    derived: { bases: { [Base.enums.Second]: { value: { player: "v1" } } } },
  })
})

it("detects a changed destination on the last play by the final score", () => {
  const game = fixture()
  const rows = game.rows.map((each, index) => index === game.rows.length - 1 ?
    { ...each, RUN3_DEST_ID: "4" } : each)
  const result = checkFile(game.events, csv(rows), 2023)[0]
  expect(result).toMatchObject({
    kind: "differs:homeScore", eventId: game.rows.length,
    stated: { HOME_SCORE_CT: "1", EVENT_RUNS_CT: "0" },
    derived: { score: { [Team.enums.HomeTeam]: 2 } },
  })
})

it("reports agreement with inferred order separately", () => {
  const game = fixture(true)
  const results = checkFile(game.events, game.csv, 2023)
  expect(results).toMatchObject([
    { kind: "agreesWithInferredOrder",
      counts: { crossingOrder: 1, "read:outOrder": 1 } },
  ])
  expect(results[0]?.counts.order).toBeUndefined()
  expect(results[0]?.uses.some((use) => use.includes("read:outOrder=1")))
    .toBe(true)
  expect(report(results, "2023", "0.12.0")).toContain("read:outOrder=1")
  const fallback = game.events.replace("play,1,0,v4,??,,8",
    "play,1,0,v4,??,,")
  expect(checkFile(fallback, game.csv, 2023)).toMatchObject([
    { kind: "agreesWithInferredOrder", counts: { order: 1,
      "readFallback:order": 1, crossingOrder: 1 } },
  ])
})

it.each([
  ["INN_CT", "2", "inning"], ["BAT_HOME_ID", "1", "half"],
  ["OUTS_CT", "1", "outs"], ["AWAY_SCORE_CT", "1", "awayScore"],
  ["HOME_SCORE_CT", "1", "homeScore"], ["BASE1_RUN_ID", "v9", "BASE1_RUN_ID"],
  ["BASE2_RUN_ID", "v9", "BASE2_RUN_ID"],
  ["BASE3_RUN_ID", "v9", "BASE3_RUN_ID"],
  ["BAT_ID", "v9", "dueBatter"], ["PIT_ID", "h9", "currentPitcher"],
  ["POS2_FLD_ID", "h9", "currentCatcher"],
])("compares %s independently", (column, value, field) => {
  const state = initial()
  expect(firstDifference(beforeFields(state, row()))).toBeUndefined()
  expect(firstDifference(beforeFields(state, row({
    [column]: value,
  })))).toMatchObject({ field, stated: value })
})

it("compares final score and game ending only", () => {
  const state = initial()
  expect(finalFields(state, row({ EVENT_RUNS_CT: "1" }))).toEqual([
    { field: "awayScore", derived: "0", stated: "1" },
    { field: "homeScore", derived: "0", stated: "0" },
    { field: "gameFinished", derived: "false", stated: "true" },
  ])
})

it("matches NP-free rows, reporting missing, extra and foreign rows", () => {
  const data = fixture()
  const game = gameOf(data.events)
  expect(rowsMatch(game, data.rows)).toBe(true)
  expect(rowsMatch(game, data.rows.slice(1))).toBe(false)
  expect(rowsMatch(game, [...data.rows, row()])).toBe(false)
  expect(rowsMatch(game, data.rows.map((each, index) => index === 1 ?
    { ...each, GAME_ID: "foreign" } : each))).toBe(false)
})

it("reads the next game afresh, CRLF and quoted comma names", () => {
  const data = fixture()
  const second = "TEST2023002"
  const text = data.events + "\n" +
    data.events.replace("TEST2023001", second)
  const rows = [...data.rows.slice(1), ...data.rows.map((each) =>
    ({ ...each, GAME_ID: second }))]
  const results = checkFile(text.replaceAll("\n", "\r\n"),
    csv(rows).replaceAll("\n", "\r\n"), 2023)
  expect(results.map((result) => result.kind)).toEqual(["rowsDoNotMatch",
    "agrees"])
  expect(gameOf(text).records[4]?.fields[2]).toBe("Name, 1")
  expect(readRows('GAME_ID,BAT_ID\r\n"a","Name, S."\r\n'))
    .toEqual([{ GAME_ID: "a", BAT_ID: "Name, S." }])
  const foreign = rows.map((each, index) => index === 1 ?
    { ...each, GAME_ID: second } : each)
  expect(checkFile(text, csv(foreign), 2023).map((result) => result.kind))
    .toEqual(["rowsDoNotMatch", "agrees"])
  const foreignLast = [...data.rows.map((each, index) =>
    index === data.rows.length - 1 ? { ...each, GAME_ID: second } : each),
  ...data.rows.map((each) => ({ ...each, GAME_ID: second }))]
  expect(checkFile(text, csv(foreignLast), 2023).map((result) => result.kind))
    .toEqual(["rowsDoNotMatch", "agrees"])
})

it("reads matching placement, pitcher alternative and refusal", () => {
  const state = initial()
  const visiting = Team.enums.VisitingTeam
  const placed = { ...state, inning: 10, due: { ...state.due, [visiting]: 2 },
    bases: { ...state.bases, [Base.enums.Second]: Option.some({
      player: PlayerId.make("v1"),
      reachedOn: { _tag: ReachedOnTag.enums.PlacedOnBase },
      pitcher: Option.none(), catcher: Option.none(),
      responsiblePitcher: Option.none(),
    }) } }
  expect(adjustment(["radj", "v1", "2"], placed)).toEqual(Result.succeed([]))
  expect(adjustment(["radj", "v9", "2"], placed)).toMatchObject({
    success: [{ _tag: GameEventKind.enums.PlacedRunner, player: "v9" }],
  })
  expect(adjustment(["radj", "v8", "2"], placed)).toMatchObject({
    failure: { detail: "placedRunnerMismatch" },
  })
})

it("names a pre-2020 extra inning before comparing placement", () => {
  const lines = [setupText()]
  const rows: Array<ReturnType<typeof row>> = []
  for (let inning = 1; inning <= 10; inning++) {
    for (const side of ["0", "1"]) {
      const prefix = side === "0" ? "v" : "h"
      const defense = side === "0" ? "h" : "v"
      for (let outs = 0; outs < 3; outs++) {
        const slot = ((inning - 1) * 3 + outs) % 9 + 1
        const batterId = prefix + String(slot)
        lines.push(["play", String(inning), side, batterId, "??", "", "8"]
          .join(","))
        rows.push(row({ EVENT_ID: String(rows.length + 1),
          INN_CT: String(inning), BAT_HOME_ID: side, OUTS_CT: String(outs),
          BAT_ID: batterId, PIT_ID: defense + "1",
          POS2_FLD_ID: defense + "2" }))
      }
    }
  }
  const { result } = checkGame(gameOf(lines.join("\n")), rows, 2019)
  expect(result).toMatchObject({
    kind: "noPlacedRunnerBefore2020", eventId: 55, unexamined: 5,
  })
})

it("reports every game and caps examples per result category", () => {
  const data = fixture()
  const { result } = checkGame(gameOf(data.events), data.rows, 2023)
  const results = Array.from({ length: 7 }, (_, index) =>
    ({ ...result, game: "GAME" + String(index) }))
  const rendered = report([...results, { ...result, kind: "rowsDoNotMatch" }],
    "2023", "0.12.0")
  expect(rendered).toContain("Games read: 8")
  expect(rendered).toContain("agrees (7, 87.50%)")
  expect(rendered).toContain("rowsDoNotMatch (1, 12.50%)")
  expect(rendered.match(/- Chadwick /gu)).toHaveLength(6)
  expect(rendered).toContain("Runner destinations come from Chadwick")
  expect(rendered).toContain("agreesWithInferredOrder takes part of its score")
  expect(rendered).toContain("Fielding credits read from the event text")
  expect(rendered).toContain("creditsDiffer:")
  expect(rendered).toContain("20 Sunset Rd., Newark, DE 19711.")
  expect(rendered).toContain("copyrighted by Retrosheet")
  expect(rendered).toContain("Chadwick 0.12.0")
  expect(rendered).toContain("Seasons 2023.")
  expect(report([], "2012", "0.99.0")).toContain("Chadwick 0.99.0")
  for (const timing of ["before", "after", "both", "neither"]) {
    expect(rendered).toContain("read:runnerCount:" + timing + ": 0")
  }
  const withCounts = { ...result, counts: {
    "read:runnerCount:before": 1, "read:runnerCount:after": 2,
    "read:runnerCount:both": 3, "read:runnerCount:neither": 4,
  } }
  const tallied = report([withCounts, withCounts], "2023", "0.12.0")
  expect(tallied).toContain("read:runnerCount:before: 2")
  expect(tallied).toContain("read:runnerCount:after: 4")
  expect(tallied).toContain("read:runnerCount:both: 6")
  expect(tallied).toContain("read:runnerCount:neither: 8")
  expect(rendered).toContain("2026-12-16")
})
