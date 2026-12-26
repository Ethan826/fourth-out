import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { GameState } from "../../src/domain/state.ts"
import { applyPitches, applyPlay } from "../../tools/chadwick/play.ts"
import { row } from "./fixtures.ts"
import { withRunners } from "./text-fixtures.ts"

const creditExamples = { creditsDiffer: ["earlier play"] }
const cursor = { sequence: "", creditExamples }
const countOf = (state: GameState | undefined) => state?.plateAppearance.count

it("clears both pitch checkpoints after a completed appearance", () => {
  const { replay } = withRunners([], 0)
  const first = applyPitches(replay, cursor, "BC")
  const played = applyPlay(first.replay, first.cursor, row({
    PITCH_SEQ_TX: "BCX", COUNT_TX: "11",
  }), "8")
  expect(played.problem).toEqual(Option.none())
  expect(played.cursor.sequence).toBe("")
  expect(played.cursor.beforeLastPitch).toBeUndefined()
  expect(played.cursor.afterLastPitch).toBeUndefined()
  expect(played.cursor.creditExamples?.creditsDiffer).toContain("earlier play")
})

it("clears both pitch checkpoints on a runner play that ends the half", () => {
  const { replay, before } = withRunners([1], 2)
  const played = applyPlay(replay, cursor, { ...before,
    EVENT_CD: "6", RUN1_CS_FL: "T", RUN1_DEST_ID: "0",
    PITCH_SEQ_TX: "B", COUNT_TX: "10",
  }, "CS2")
  expect(played.problem).toEqual(Option.none())
  expect(played.cursor.sequence).toBe("")
  expect(played.cursor.beforeLastPitch).toBeUndefined()
  expect(played.cursor.afterLastPitch).toBeUndefined()
  expect(played.cursor.creditExamples?.creditsDiffer).toContain("earlier play")
})

it("retains the foul fly error's own sequence and both checkpoints", () => {
  const { replay } = withRunners([], 0)
  const first = applyPitches(replay, cursor, "BC")
  const played = applyPlay(first.replay, first.cursor, row({
    EVENT_CD: "13", PITCH_SEQ_TX: "BCF", COUNT_TX: "11", ERR1_FLD_CD: "3",
  }), "FLE3")
  expect(played.problem).toEqual(Option.none())
  expect(played.cursor.sequence).toBe("BCF")
  expect(countOf(played.cursor.beforeLastPitch))
    .toEqual(Option.some({ balls: 1, strikes: 1 }))
  expect(countOf(played.cursor.afterLastPitch))
    .toEqual(Option.some({ balls: 1, strikes: 2 }))
  expect(played.cursor.creditExamples?.creditsDiffer).toContain("earlier play")
})

it("returns updated pitch checkpoints when only the play is refused", () => {
  const { replay } = withRunners([], 0)
  const played = applyPlay(replay, cursor, row({
    EVENT_CD: "99", PITCH_SEQ_TX: "B", COUNT_TX: "10",
  }), "8")
  expect(played.problem).toEqual(Option.some({
    kind: "rowNotTranslated:eventCode:99", state: played.replay.state,
  }))
  expect(played.replay.events).toHaveLength(1)
  expect(played.cursor.sequence).toBe("B")
  expect(countOf(played.cursor.beforeLastPitch))
    .toEqual(Option.some({ balls: 0, strikes: 0 }))
  expect(countOf(played.cursor.afterLastPitch))
    .toEqual(Option.some({ balls: 1, strikes: 0 }))
  expect(played.cursor.creditExamples?.creditsDiffer).toContain("earlier play")
})
