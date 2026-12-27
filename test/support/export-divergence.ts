import { expect } from "@effect/vitest"
import { Predicate } from "effect"
import { ExportRecordKind } from "../../src/domain/export-records.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { projected } from "./export.ts"

/** The complete opening of a Retrosheet file with the box four setup. */
export const boxFourOpening = `id,BAL198206270
version,2
info,visteam,DET
info,hometeam,BAL
info,date,1982/06/27
info,number,0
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

/** The complete opening of a file with the substitution test lineups. */
export const lineupOpening = `id,BAL198206270
version,2
info,visteam,V
info,hometeam,H
info,date,1982/06/27
info,number,0
info,usedh,false
start,v1,"v1",0,1,2
start,v2,"v2",0,2,3
start,v3,"v3",0,3,4
start,v4,"v4",0,4,5
start,v5,"v5",0,5,6
start,v6,"v6",0,6,7
start,v7,"v7",0,7,8
start,v8,"v8",0,8,9
start,v9,"v9",0,9,1
start,h1,"h1",1,1,2
start,h2,"h2",1,2,3
start,h3,"h3",1,3,4
start,h4,"h4",1,4,5
start,h5,"h5",1,5,6
start,h6,"h6",1,6,7
start,h7,"h7",1,7,8
start,h8,"h8",1,8,9
start,h9,"h9",1,9,1
`

/** Check the entire file and that notes claim no effective references. */
export const expectDivergenceFile = (
  ledger: ReadonlyArray<EncodedGameEntry>, expected: string,
) => {
  const result = projected(ledger)
  expect(result.text).toBe(expected)
  const notes = result.projection.records.filter((record) =>
    Predicate.isTagged(record, ExportRecordKind.enums.Divergence))
  for (const note of notes) expect(note.sources).toEqual([])
  return result
}
