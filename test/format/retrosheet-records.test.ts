import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { encodeEventFile } from "../../src/format/retrosheet/index.ts"
import { batterPlay, id } from "../support/encoded.ts"
import { kinds, readRecord } from "./retrosheet-fixtures.ts"

const away = Team.enums.VisitingTeam
const home = Team.enums.HomeTeam
const sources = [{ entry: id("7@A"), version: id("8@A"), item: 0 }]
const starter = {
  _tag: kinds.Start, playerId: "p1", name: "One, Player",
  team: away, slot: 0, position: 1, sources,
}
const noPlay = {
  _tag: kinds.Play, inning: 2, team: home, batterId: "h1",
  pitches: [], sources,
}
const gameId = { _tag: kinds.GameId, id: "TST202612180", sources }
const info = { _tag: kinds.Info, key: "visteam", value: "DET", sources }
const comment = { _tag: kinds.Comment, text: "First, then second", sources }

it("writes every record kind in supplied order without source metadata", () => {
  const records = [
    gameId,
    { _tag: kinds.Version, sources },
    info,
    starter,
    { ...starter, team: home, playerId: "dh1", name: "DH", slot: 5,
      position: 10 },
    { ...starter, _tag: kinds.Sub, playerId: "ph1", name: "PH", slot: 1,
      position: 11 },
    { ...starter, _tag: kinds.Sub, team: home, playerId: "pr1", name: "PR",
      slot: 2, position: 12 },
    noPlay,
    { ...noPlay, team: away, inning: 3, count: { balls: 2, strikes: 1 },
      play: batterPlay(BatterResult.enums.Walk, "h1") },
    comment,
    { _tag: kinds.RunnerPlaced, playerId: "pr1", base: Base.enums.Second,
      sources },
    { _tag: kinds.ResponsibilityOverride, pitcherId: "milla002",
      base: Base.enums.First, sources },
  ]
  expect(encodeEventFile(records.map(readRecord))).toEqual(Result.succeed(
    'id,TST202612180\n' +
    'version,2\n' +
    'info,visteam,DET\n' +
    'start,p1,"One, Player",0,0,1\n' +
    'start,dh1,"DH",1,5,10\n' +
    'sub,ph1,"PH",0,1,11\n' +
    'sub,pr1,"PR",1,2,12\n' +
    'play,2,1,h1,??,,NP\n' +
    'play,3,0,h1,21,,W\n' +
    'com,"First, then second"\n' +
    'radj,pr1,2\n' +
    'presadj,milla002,1\n',
  ))
  expect(encodeEventFile([comment, gameId].map(readRecord))).toEqual(
    Result.succeed('com,"First, then second"\nid,TST202612180\n'),
  )
})

it.each([
  { record: { ...starter, name: 'One"Player' }, field: "name" },
  { record: { ...comment, text: 'A"B' }, field: "text" },
  { record: { ...gameId, id: 'A"B' }, field: "id" },
])("refuses a quote at $field", ({ record, field }) => {
  expect(encodeEventFile([gameId, record].map(readRecord))).toMatchObject({
    failure: {
      _tag: "RetrosheetFieldRefused", recordIndex: 1, field,
      reason: "DoubleQuote",
    },
  })
})

it.each([
  { record: { ...gameId, id: "A,B" }, field: "id", reason: "Comma" },
  { record: { ...info, value: "A,B" }, field: "value", reason: "Comma" },
  { record: { ...info, key: "A,B" }, field: "key", reason: "Comma" },
  { record: { ...gameId, id: "A\nB" }, field: "id", reason: "LineBreak" },
  { record: { ...info, value: "A\rB" }, field: "value", reason: "LineBreak" },
  { record: { ...starter, name: "A\nB" }, field: "name", reason: "LineBreak" },
  { record: { ...comment, text: "A\nB" }, field: "text", reason: "LineBreak" },
  { record: { ...noPlay, batterId: "A,B" }, field: "batterId",
    reason: "Comma" },
])("refuses $reason at $field", ({ record, field, reason }) => {
  expect(encodeEventFile([gameId, record].map(readRecord))).toMatchObject({
    failure: { _tag: "RetrosheetFieldRefused", recordIndex: 1, field, reason },
  })
})

it.each([
  { location: "7,8", reason: "Comma" },
  { location: '7"8', reason: "DoubleQuote" },
  { location: "7\n8", reason: "LineBreak" },
])("refuses $reason in location text", ({ location, reason }) => {
  const record = { ...noPlay, play: batterPlay(BatterResult.enums.Single,
    "h1", { battedBall: { location } }) }
  expect(encodeEventFile([gameId, record].map(readRecord))).toMatchObject({
    failure: {
      _tag: "RetrosheetFieldRefused", recordIndex: 1,
      field: "play.battedBall.location", reason,
    },
  })
})

it.each([
  "7/DP", "6.B-2", "7;8", "7+8", "7-8", "7(8)", "7#", "7!",
  "7++", "7+-", "+", "-", "7ld", "7 LD", "7\tLD", "７", "É",
])("refuses invalid location %j", (location) => {
  const record = { ...noPlay, play: batterPlay(BatterResult.enums.Single,
    "h1", { battedBall: { location } }) }
  expect(encodeEventFile([gameId, record].map(readRecord))).toMatchObject({
    failure: {
      _tag: "InvalidBattedBallLocation", recordIndex: 1,
      field: "play.battedBall.location",
      reason: "Use digits or capital letters, optionally ending in + or -",
    },
  })
})
