import { expect, it } from "@effect/vitest"
import { checkFile } from "../../tools/chadwick/report.ts"
import { csvFile, eventFile } from "./hand-game.ts"

it("reports an absent first field for an unterminated comment", () => {
  const events = eventFile.replace("play,1,0,v1,10,B,NP",
    'com,"unterminated comment\nplay,1,0,v1,10,B,NP')
  expect(checkFile(events, csvFile, 2023)).toMatchObject([
    { kind: "recordNotRead:record:undefined" },
  ])
})
