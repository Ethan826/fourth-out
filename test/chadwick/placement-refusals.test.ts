import { assert, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { decodeGameEvent } from "../../src/domain/events.ts"
import { creditPlay } from "../../tools/chadwick/credit-check.ts"
import { translateLegacy } from "../../tools/chadwick/translate.ts"
import { between, pickoff } from "../support/plays.ts"
import { row } from "./fixtures.ts"

const runnersSafe = row({
  EVENT_CD: "20", BAT_DEST_ID: "1",
  BASE1_RUN_ID: "v9", RUN1_DEST_ID: "2",
  BASE2_RUN_ID: "v8", RUN2_DEST_ID: "3",
  BASE3_RUN_ID: "v7", RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1",
})

it.each([
  "S.1X2(63)", "S.2X3(63)", "S.3XH(63)", "S.BX2(63)",
])("refuses the lone incompatible outcome in %s", (text) => {
  const event = translateLegacy(runnersSafe, text, false).value
  assert(Result.isSuccess(event))
  expect(creditPlay(event.success, text).unread).toBe("outcomePlacement")
})

it.each([
  ["PO2(13)+PO1(13)", "partPlacement"],
  ["PO1(13)+PO2(13)", "partOutcome"],
])("returns the first part refusal in %s", (text, reason) => {
  const event = decodeGameEvent(between([pickoff(Base.enums.First)]))
  assert(Result.isSuccess(event))
  expect(creditPlay(event.success, text).unread).toBe(reason)
})
