import { assert, expect, it } from "@effect/vitest"
import { String as Str } from "effect"
import { checkFile, report } from "../../tools/chadwick/report.ts"
import { csv, emptyCreditColumns } from "./fixtures.ts"
import { fixture } from "./game-fixture.ts"

it("counts differing rows, bounds evidence within a game, and replays", () => {
  const game = fixture()
  const correct = game.rows.map((each) => ({ ...emptyCreditColumns(), ...each,
    PO1_FLD_CD: each.EVENT_CD === "2" ? "8" : "0",
  }))
  const agreeing = checkFile(game.events, csv(correct), 2023)[0]
  assert(agreeing !== undefined)
  expect(agreeing.kind).toBe("agrees")
  expect(agreeing.counts.creditsAgree).toBe(game.rows.length)
  const changed = correct.map((each) => ({ ...each,
    PO1_FLD_CD: "1", ASS1_FLD_CD: "2",
  }))
  const differing = checkFile(game.events, csv(changed), 2023)[0]
  assert(differing !== undefined)
  expect(differing.kind).toBe(agreeing.kind)
  expect(differing.derived).toEqual(agreeing.derived)
  expect(differing.unexamined).toBe(0)
  expect(differing.uses).toEqual(agreeing.uses)
  expect(differing.counts).toMatchObject({
    creditsDiffer: game.rows.length, putouts: game.rows.length,
    assists: game.rows.length,
  })
  expect(differing.creditExamples.creditsDiffer).toHaveLength(5)
  expect(differing.creditExamples.putouts).toHaveLength(5)
  expect(differing.creditExamples.assists).toHaveLength(5)
  const rendered = report([differing, differing], "2023", "0.12.0")
  const details = rendered.split("### creditsDiffer")[1]?.split("###")[0]
  expect(details?.match(/EVENT_ID/gu)).toHaveLength(5)
  expect(rendered).toContain(Str.ReducerConcat.combineAll([
    "creditsDiffer: ", String(game.rows.length * 2),
  ]))
})

it("counts credits only through the game's first result", () => {
  const game = fixture()
  const rows = game.rows.map((each, index) => index === 1 ?
    { ...each, OUTS_CT: "2" } : each)
  const stopped = checkFile(game.events, csv(rows), 2023)[0]
  assert(stopped !== undefined)
  expect(stopped.kind).toBe("differs:outs")
  expect(stopped.counts.creditsAgree).toBe(1)
  expect(stopped.unexamined).toBe(rows.length - 2)
})

it("keeps the first five event IDs, the first kind order and the exact evidence", () => {
  const game = fixture()
  const rows = game.rows.map((each, index) => ({
    ...emptyCreditColumns(), ...each,
    PO1_FLD_CD: index < 6 ? "1" : each.EVENT_CD === "2" ? "8" : "0",
    ERR1_FLD_CD: index === 0 ? "2" : "0",
    ASS1_FLD_CD: index === 1 ? "3" : "0",
  }))
  const checked = checkFile(game.events, csv(rows), 2023)[0]
  assert(checked !== undefined)
  expect(checked.kind).toBe("agrees")
  expect(checked.counts.creditsDiffer).toBe(6)
  expect(Object.keys(checked.creditExamples)).toEqual([
    "creditsDiffer", "putouts", "errors", "assists", "creditsAgree",
  ])
  expect(checked.creditExamples.creditsDiffer?.map((example) =>
    /EVENT_ID (\d+)/u.exec(example)?.[1])).toEqual(["1", "2", "3", "4", "5"])
  expect(checked.creditExamples.putouts?.map((example) =>
    /EVENT_ID (\d+)/u.exec(example)?.[1])).toEqual(["1", "2", "3", "4", "5"])
  expect(checked.creditExamples.creditsDiffer?.[0]).toBe(
    'TEST2023001, EVENT_ID 1, S | derived {"putouts":[],"assists":[],"errors":[]}' +
    ' | Chadwick {"putouts":["pitcher"],"assists":[],"errors":["catcher"]}',
  )
})

it("keeps the audited credit and example when replay refuses the play", () => {
  const game = fixture()
  const rows = game.rows.map((each, index) => index === 1 ?
    { ...each, EVENT_CD: "20", BAT_DEST_ID: "1", PO1_FLD_CD: "1" } : each)
  const events = game.events.replace("play,1,0,v2,??,,8", "play,1,0,v2,??,,S")
  const checked = checkFile(events, csv(rows), 2023)[0]
  assert(checked !== undefined)
  expect(checked.kind).toBe("stepRefused:RunnersOnOneBase")
  expect(checked.eventId).toBe(2)
  expect(checked.counts).toMatchObject({ creditsAgree: 1, creditsDiffer: 1, putouts: 1 })
  expect(checked.creditExamples.creditsDiffer).toEqual([
    'TEST2023001, EVENT_ID 2, S | derived {"putouts":[],"assists":[],"errors":[]}' +
    ' | Chadwick {"putouts":["pitcher"],"assists":[],"errors":[]}',
  ])
})
