import { expect, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { ExportRecord, ExportRecordKind } from "../../src/domain/export.ts"
import { Team } from "../../src/domain/game.ts"

const kinds = ExportRecordKind.enums
const decode = Schema.decodeUnknownResult(ExportRecord)
const starter = {
  _tag: kinds.Start, playerId: "p1", name: "Player One",
  team: Team.enums.VisitingTeam, slot: 0, position: 1, sources: [],
}
const play = {
  _tag: kinds.Play, inning: 1, team: Team.enums.HomeTeam,
  batterId: "h1", pitches: [], sources: [],
}

it("decodes a starter and a play with unknown count and no pitches", () => {
  expect(Result.isSuccess(decode(starter))).toBe(true)
  expect(Result.isSuccess(decode(play))).toBe(true)
})

it.each([
  { ...starter, slot: 10 }, { ...starter, slot: -1 },
  { ...starter, position: 13 }, { ...starter, position: 0 },
  { ...play, inning: 0 }, { ...play, inning: 1.5 },
  { ...play, _tag: "unrecognizedRecord" },
  { ...play, count: { balls: 4, strikes: 0 } },
  { ...play, count: { balls: 0, strikes: 3 } },
])("refuses invalid record %j", (record) => {
  expect(Result.isFailure(decode(record))).toBe(true)
})
