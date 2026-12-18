import { expect, it } from "@effect/vitest"
import { Match, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { PitchMarker } from "../../src/domain/export.ts"
import { Team } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, RunnerPlayKind, RunnerPlayTiming } from
  "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventFile } from "../../src/format/retrosheet/index.ts"
import {
  batterPlay, id, pitch, reached, runnerPlay, type EncodedBatterPlay,
  type EncodedRunnerPlay,
} from "../support/encoded.ts"
import { boxFour } from "../support/worked/section-13-1.ts"
import { kinds, readRecord } from "./retrosheet-fixtures.ts"

const away = Team.enums.VisitingTeam
const home = Team.enums.HomeTeam
const bases = Base.enums
const positions = FieldingPosition.enums
const results = BatterResult.enums

const starter = (
  team: Team, playerId: string, name: string, slot: number, position: number,
) => ({ _tag: kinds.Start, team, playerId, name, slot, position, sources: [] })

const starts = [
  starter(away, "d1", "D1", 1, 8),
  starter(away, "d2", "D2", 2, 4),
  starter(away, "d3", "D3", 3, 6),
  starter(away, "d4", "D4", 4, 3),
  starter(away, "d5", "D5", 5, 7),
  starter(away, "d6", "D6", 6, 5),
  starter(away, "d7", "D7", 7, 10),
  starter(away, "d8", "D8", 8, 9),
  starter(away, "d9", "Bill Fahey", 9, 2),
  starter(away, "morrj001", "Jack Morris", 0, 1),
  starter(home, "bumba001", "Al Bumbry", 1, 8),
  starter(home, "b2", "Jim Dwyer", 2, 9),
  starter(home, "b3", "John Lowenstein", 3, 7),
  starter(home, "murre001", "Eddie Murray", 4, 3),
  starter(home, "ripkc001", "Cal Ripken", 5, 6),
  starter(home, "b6", "Terry Crowley", 6, 5),
  starter(home, "b7", "Joe Nolan", 7, 2),
  starter(home, "b8", "Lenn Sakata", 8, 4),
  starter(home, "b9", "B9", 9, 10),
  starter(home, "bp", "BP", 0, 1),
]

const source = (entry: string, item = 0) =>
  ({ entry: id(entry), version: id(entry), item })

const playLine = (
  team: Team, batterId: string, entry: string,
  play: EncodedBatterPlay | EncodedRunnerPlay,
) => ({
  _tag: kinds.Play, team, inning: 1, batterId, play,
  pitches: [], sources: [source(entry)],
})

const intentional = pitch(PitchOutcome.enums.IntentionalBall)

const plays = [
  playLine(away, "d1", "2@A", batterPlay(results.Strikeout, "d1")),
  playLine(away, "d2", "3@A", batterPlay(results.FieldedOut, "d2", {
    fielders: [positions.Shortstop, positions.FirstBase],
  })),
  playLine(away, "d3", "4@A", batterPlay(results.FieldedOut, "d3", {
    fielders: [positions.CenterField],
  })),
  playLine(home, "bumba001", "5@A", batterPlay(results.Strikeout, "bumba001")),
  playLine(home, "b2", "6@A", batterPlay(results.Single, "b2", {
    fielders: [positions.SecondBase],
  })),
  playLine(home, "b3", "7@A", batterPlay(results.Single, "b3", {
    fielders: [positions.LeftField],
    runners: { [bases.First]: reached(bases.Second) },
  })),
  {
    ...playLine(home, "murre001", "8@A", runnerPlay(
      [{ _tag: RunnerPlayKind.enums.PassedBall, fielders: [] }],
      RunnerPlayTiming.enums.OnPitch,
      {
        [bases.Second]: reached(bases.Third),
        [bases.First]: reached(bases.Second),
      },
    )),
    count: { balls: 1, strikes: 0 }, pitches: [intentional],
    sources: [source("8@A"), source("8@A", 1)],
  },
  {
    ...playLine(home, "murre001", "9@A",
      batterPlay(results.IntentionalWalk, "murre001")),
    count: { balls: 3, strikes: 0 },
    pitches: [intentional, { _tag: PitchMarker.enums.RunnerPlay },
      intentional, intentional, intentional],
    sources: [source("9@A"), source("9@A", 1), source("9@A", 2),
      source("9@A", 3)],
  },
]

const expected = `id,TST202612180
version,2
info,visteam,DET
info,hometeam,BAL
info,usedh,true
start,d1,"D1",0,1,8
start,d2,"D2",0,2,4
start,d3,"D3",0,3,6
start,d4,"D4",0,4,3
start,d5,"D5",0,5,7
start,d6,"D6",0,6,5
start,d7,"D7",0,7,10
start,d8,"D8",0,8,9
start,d9,"Bill Fahey",0,9,2
start,morrj001,"Jack Morris",0,0,1
start,bumba001,"Al Bumbry",1,1,8
start,b2,"Jim Dwyer",1,2,9
start,b3,"John Lowenstein",1,3,7
start,murre001,"Eddie Murray",1,4,3
start,ripkc001,"Cal Ripken",1,5,6
start,b6,"Terry Crowley",1,6,5
start,b7,"Joe Nolan",1,7,2
start,b8,"Lenn Sakata",1,8,4
start,b9,"B9",1,9,10
start,bp,"BP",1,0,1
play,1,0,d1,??,,K
play,1,0,d2,??,,63
play,1,0,d3,??,,8
play,1,1,bumba001,??,,K
play,1,1,b2,??,,S4
play,1,1,b3,??,,S7.1-2
play,1,1,murre001,10,I,PB.2-3;1-2
play,1,1,murre001,30,I.III,IW
`

it("writes section 13.1 box Four as a complete event file", () => {
  const originalEvents = boxFour.flatMap(({ act }) =>
    Match.value(act).pipe(
      Match.tag(EntryKind.enums.Record, ({ events }) => events),
      Match.orElse(() => []),
    ))
  const projectedEvents = plays.flatMap((record) => [
    ...record.pitches.slice(record.pitches.length - record.sources.length + 1),
    record.play,
  ])
  expect(projectedEvents).toEqual(originalEvents)
  const records = [
    { _tag: kinds.GameId, id: "TST202612180", sources: [] },
    { _tag: kinds.Version, sources: [] },
    { _tag: kinds.Info, key: "visteam", value: "DET", sources: [] },
    { _tag: kinds.Info, key: "hometeam", value: "BAL", sources: [] },
    { _tag: kinds.Info, key: "usedh", value: "true", sources: [] },
    ...starts,
    ...plays,
  ]
  expect(encodeEventFile(records.map(readRecord)))
    .toEqual(Result.succeed(expected))
})
