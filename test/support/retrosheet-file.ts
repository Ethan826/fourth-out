import { Result } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { Team } from "../../src/domain/game.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { RetrosheetStatus, type ExportStop } from "../../src/domain/retrosheet-file.ts"
import { planRetrosheetFile } from "../../src/features/retrosheet-file.ts"
import { encodeEventFile } from "../../src/format/retrosheet/index.ts"
import { setupEntry } from "./encoded.ts"
import { extend } from "./export.ts"
import { eventRef, typed } from "./step.ts"
import { gameOf } from "./step-rows.ts"
import { boxFourSetup } from "./worked/setup.ts"

export const fileHeader = { date: { year: 2014, month: 4, day: 1 }, number: 0 }
export const whole = { _tag: RetrosheetStatus.enums.Whole }
export const partial = (over: boolean, missing: number, stop: ExportStop) =>
  ({ _tag: RetrosheetStatus.enums.Partial, over, missing, stop })

export const omitted = (
  ref: string, event: EncodedGameEvent,
  reason: LeftOutReason = LeftOutReason.enums.NotInSubset,
) => ({ event: eventRef(ref), reason, input: typed(event) })

export const withHome = (id: string) => setupEntry("1@A", {
  ...boxFourSetup,
  teams: { ...boxFourSetup.teams, [Team.enums.HomeTeam]: {
    ...boxFourSetup.teams[Team.enums.HomeTeam], id,
  } },
})

export const homeGame = (id: string, ...events: ReadonlyArray<EncodedGameEvent>) =>
  gameOf(extend([withHome(id)], ...events))

export const writtenFile = (game: Game) => Result.gen(function* () {
  const { records, ...info } = yield* planRetrosheetFile(game, fileHeader)
  const text = yield* encodeEventFile(records)
  return { ...info, text }
})

export const openingText = (id = "BAL201404010", home = "BAL", number = 0) =>
  `id,${id}
version,2
info,visteam,DET
info,hometeam,${home}
info,date,2014/04/01
info,number,${String(number)}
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
`

export const calledPlays = `play,1,0,d1,00,,K
play,1,0,d2,00,,K
play,1,0,d3,00,,K
play,1,1,bumba001,00,,HR
play,1,1,b2,00,,K
play,1,1,b3,00,,K
play,1,1,murre001,00,,K
play,2,0,d4,00,,K
play,2,0,d5,00,,K
play,2,0,d6,00,,K
play,2,1,ripkc001,00,,K
play,2,1,b6,00,,K
play,2,1,b7,00,,K
play,3,0,d7,00,,K
play,3,0,d8,00,,K
play,3,0,d9,00,,K
play,3,1,b8,00,,K
play,3,1,b9,00,,K
play,3,1,bumba001,00,,K
play,4,0,d1,00,,K
play,4,0,d2,00,,K
play,4,0,d3,00,,K
play,4,1,b2,00,,K
play,4,1,b3,00,,K
play,4,1,murre001,00,,K
play,5,0,d4,00,,K
play,5,0,d5,00,,K
play,5,0,d6,00,,K
play,5,1,ripkc001,00,,K
play,5,1,b6,00,,K
play,5,1,b7,00,,K
`

export const emptyPartialLine =
  'com,"fourth-out: partial game. The game is not over. The file stops in the top of inning 1 with 0 outs."\n'
