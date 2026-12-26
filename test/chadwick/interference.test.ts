import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { applyPlay, type PitchCursor } from "../../tools/chadwick/play.ts"
import { row } from "./fixtures.ts"
import { withRunners } from "./text-fixtures.ts"

it("refuses a mismatched interference count before applying X", () => {
  const { replay } = withRunners([], 0)
  const cursor: PitchCursor = { sequence: "" }
  const input = row({ EVENT_CD: "17", BAT_DEST_ID: "1", ERR1_FLD_CD: "2",
    PITCH_SEQ_TX: "CCBX", COUNT_TX: "02" })
  const played = applyPlay(replay, cursor, input, "C/E2")
  expect(played.problem).toMatchObject({ value: { kind: "differs:count" } })
  expect(played.replay.events).toHaveLength(3)
  expect(played.replay.state.plateAppearance.count).toEqual(
    Option.some({ balls: 1, strikes: 2 }),
  )
  expect(played.replay.state.plateAppearance.pending)
    .toBe(PendingResult.enums.Open)
  expect(played.problem)
    .toMatchObject({ value: { state: played.replay.state } })
})

it("keeps the runner-going marker on the interference pitch", () => {
  const { replay, cursor, before } = withRunners([1], 0)
  const input = { ...before, EVENT_CD: "17", BAT_DEST_ID: "1",
    ERR1_FLD_CD: "2", RUN1_DEST_ID: "2", PITCH_SEQ_TX: "1BB>X",
    COUNT_TX: "20" }
  const played = applyPlay(replay, cursor, input, "C/E2.1-2")
  expect(played.problem).toEqual(Option.none())
  expect(played.replay.events.slice(-2)).toMatchObject([
    { _tag: GameEventKind.enums.Pitch, outcome: PitchOutcome.enums.InPlay,
      runnerGoing: true },
    { _tag: GameEventKind.enums.BatterPlay,
      result: BatterResult.enums.CatchersInterference },
  ])
  expect(played.replay.state.bases[Base.enums.Second]).toMatchObject({
    value: { player: "v1" },
  })
  expect(played.replay.state.bases[Base.enums.First]).toMatchObject({
    value: { player: "v2" },
  })
})

it.each([
  ["C/E2", "2", FieldingPosition.enums.Catcher],
  ["C/E1/OBS/G34S", "1", FieldingPosition.enums.Pitcher],
  ["C/E3/OBS/G3S-", "3", FieldingPosition.enums.FirstBase],
])("replays %s with the interfering fielder from ERR1_FLD_CD",
  (eventText, fieldingCode, fielder) => {
    const { replay, cursor } = withRunners([], 0)
    const input = row({ EVENT_CD: "17", BAT_DEST_ID: "1", FLD_CD: "0",
      ERR1_FLD_CD: fieldingCode, PITCH_SEQ_TX: "X", COUNT_TX: "00" })
    const played = applyPlay(replay, cursor, input, eventText)
    expect(played.problem).toEqual(Option.none())
    expect(played.replay.events).toMatchObject([
      { _tag: GameEventKind.enums.Pitch, outcome: PitchOutcome.enums.InPlay },
      { _tag: GameEventKind.enums.BatterPlay,
        result: BatterResult.enums.CatchersInterference, fielders: [fielder] },
    ])
    expect(played.replay.state.bases[Base.enums.First]).toMatchObject({
      value: { player: "v1" },
    })
  })
