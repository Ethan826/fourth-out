import { expect, it } from "@effect/vitest"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { BatterResult, RunnerPlayKind } from "../../src/domain/plays.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import { expectEvent, row } from "./fixtures.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

const runner = RunnerPlayKind.enums
const batter = BatterResult.enums
const origins = RunnerOrigin.enums
const reached = (base: Base) =>
  ({ _tag: DestinationKind.enums.Reached, base, credits: [] })
const out = (at: PlateBase) =>
  ({ _tag: DestinationKind.enums.Out, at, credits: [] })
const steal = (base: Base) => ({ _tag: runner.StolenBase, base, fielders: [] })
const strikeout = {
  _tag: GameEventKind.enums.BatterPlay, result: batter.Strikeout,
  assertedBatter: "v1", fielders: [], marks: [],
}

it("translates K+SB2", () => {
  expectEvent(row({ EVENT_CD: "3", BASE1_RUN_ID: "v9",
    RUN1_SB_FL: "T", RUN1_DEST_ID: "2" }), "K+SB2", {
    ...strikeout, alongside: [steal(Base.enums.Second)],
    runners: { [origins.Batter]: out(PlateBase.enums.First),
      [origins.First]: reached(Base.enums.Second) },
  })
})

it("translates K+CS2(24)", () => {
  expectEvent(row({ EVENT_CD: "3", BASE1_RUN_ID: "v9",
    RUN1_CS_FL: "T" }), "K+CS2(24)", {
    ...strikeout, alongside: [{ _tag: runner.CaughtStealing,
      base: Base.enums.Second, fielders: [FieldingPosition.enums.Catcher,
        FieldingPosition.enums.SecondBase] }],
    runners: { [origins.Batter]: out(PlateBase.enums.First),
      [origins.First]: out(PlateBase.enums.Second) },
  })
})

it("translates W+SB3", () => {
  expectEvent(row({ EVENT_CD: "14", BASE2_RUN_ID: "v9", BAT_DEST_ID: "1",
    RUN2_SB_FL: "T", RUN2_DEST_ID: "3" }), "W+SB3", {
    ...strikeout, result: batter.Walk, alongside: [steal(Base.enums.Third)],
    runners: { [origins.Batter]: reached(Base.enums.First),
      [origins.Second]: reached(Base.enums.Third) },
  })
})

it("translates a double steal on a strikeout", () => {
  expectEvent(row({ EVENT_CD: "3", BASE1_RUN_ID: "v8", BASE2_RUN_ID: "v9",
    RUN1_SB_FL: "T", RUN2_SB_FL: "T", RUN1_DEST_ID: "2",
    RUN2_DEST_ID: "3" }), "K+SB3;SB2", {
    ...strikeout,
    alongside: [steal(Base.enums.Second), steal(Base.enums.Third)],
    runners: { [origins.Batter]: out(PlateBase.enums.First),
      [origins.First]: reached(Base.enums.Second),
      [origins.Second]: reached(Base.enums.Third) },
  })
})

it("translates a pickoff alongside a strikeout", () => {
  expectEvent(row({ EVENT_CD: "3", BASE1_RUN_ID: "v9",
    RUN1_PK_FL: "T" }), "K+PO1", {
    ...strikeout, alongside: [{ _tag: runner.Pickoff,
      base: Base.enums.First, fielders: [] }],
    runners: { [origins.Batter]: out(PlateBase.enums.First),
      [origins.First]: out(PlateBase.enums.First) },
  })
})

it("refuses a balk code marked as a batter event", () => {
  expect(translate(row({ EVENT_CD: "11", BAT_EVENT_FL: "T",
    BASE1_RUN_ID: "v9", RUN1_DEST_ID: "2" }), "K+BK", false).value)
    .toMatchObject({ failure: { detail: "balkAlongside" } })
})
