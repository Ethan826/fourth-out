import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, RbiMark, RunMark, RunnerPlayKind } from
  "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventField } from "../../src/format/retrosheet/index.ts"
import {
  batterPlay, credit, home, out, reached, type EncodedOutcome,
  type EncodedBatterPlay, type EncodedPart,
} from "../support/encoded.ts"
import { readPlay } from "./retrosheet-fixtures.ts"

const bases = Base.enums
const batterOrigin = RunnerOrigin.enums.Batter
const positions = FieldingPosition.enums
const results = BatterResult.enums
const kinds = RunnerPlayKind.enums

const write = (runners: EncodedBatterPlay["runners"]) =>
  encodeEventField(readPlay(batterPlay(results.Single, "h1", { runners })))

it("writes stated advances from third through batter", () => {
  const runners = {
    [batterOrigin]: reached(bases.First),
    [bases.First]: reached(bases.Second),
    [bases.Second]: out(bases.Third, {
      credits: [credit(positions.Shortstop, positions.ThirdBase)],
    }),
    [bases.Third]: home(),
  }
  const reversed = {
    [bases.Third]: runners[bases.Third],
    [bases.Second]: runners[bases.Second],
    [bases.First]: runners[bases.First],
    [batterOrigin]: runners[batterOrigin],
  }
  expect(write(runners)).toEqual(Result.succeed("S.3-H;2X3(65);1-2;B-1"))
  expect(write(reversed)).toEqual(Result.succeed("S.3-H;2X3(65);1-2;B-1"))
})

const mixed: EncodedOutcome = {
  ...reached(bases.Second),
  credits: [{
    handlers: [
      { position: positions.LeftField, madeError: false },
      { position: positions.SecondBase, madeError: true },
    ],
    throwingError: false,
  }],
}
const separate: EncodedOutcome = {
  ...out(bases.Third),
  credits: [
    credit(positions.CenterField, positions.Shortstop, positions.ThirdBase),
    { handlers: [{ position: positions.CenterField, madeError: true }],
      throwingError: false },
  ],
}
const throwing: EncodedOutcome = {
  ...reached(bases.Third),
  credits: [{
    handlers: [{ position: positions.ThirdBase, madeError: true }],
    throwingError: true,
  }],
}

it("writes X for a canceled out and an out with separate credits", () => {
  expect(write({ [batterOrigin]: mixed })).toEqual(Result.succeed("S.BX2(7E4)"))
  expect(write({ [batterOrigin]: separate }))
    .toEqual(Result.succeed("S.BX3(865)(E8)"))
  expect(write({ [bases.First]: throwing }))
    .toEqual(Result.succeed("S.1-3(E5/TH)"))
})

it.each([
  { credits: [credit(positions.CenterField), ...mixed.credits] },
  { credits: [...mixed.credits, credit(positions.CenterField)] },
])("writes the mixed group first on a safe advance", ({ credits }) => {
  expect(write({ [batterOrigin]: { ...mixed, credits } }))
    .toEqual(Result.succeed("S.BX2(7E4)(8)"))
  expect(write({ [bases.Third]: { ...home(), credits } }))
    .toEqual(Result.succeed("S.3XH(7E4)(8)"))
})

it("keeps the other credit groups in their supplied order", () => {
  const credits = [
    credit(positions.CenterField), ...mixed.credits,
    credit(positions.RightField), ...mixed.credits,
  ]
  expect(write({ [batterOrigin]: { ...mixed, credits } }))
    .toEqual(Result.succeed("S.BX2(7E4)(8)(9)(7E4)"))
})

it.each([reached(bases.Second), home()])(
  "refuses safe outcomes with only clean handling credits", (outcome) => {
    expect(write({ [bases.First]: {
      ...outcome, credits: [credit(positions.Shortstop)],
    } })).toMatchObject({ failure: {
      _tag: "SafeAdvanceWithOutCredit", recordIndex: 0,
      field: `play.runners.${bases.First}.credits`,
      reason: "A safe outcome cannot credit a clean out without an error",
    } })
  },
)

it("refuses an out canceled by an error in the same group", () => {
  const outcome = { ...out(bases.Second), credits: mixed.credits }
  expect(write({ [bases.First]: outcome })).toMatchObject({ failure: {
    _tag: "OutAdvanceWithMixedCredit", recordIndex: 0,
    field: `play.runners.${bases.First}.credits`,
    reason: "An error in the same credit group cancels the out",
  } })
})

it.each<EncodedPart>([
  { _tag: kinds.CaughtStealing, base: bases.Third, fielders: [] },
  { _tag: kinds.Pickoff, base: bases.Second, fielders: [] },
  { _tag: kinds.PickoffCaughtStealing, base: bases.Third, fielders: [] },
])("refuses $_tag without fielders as a cause", (cause) => {
  expect(write({ [bases.Second]: { ...out(bases.Third), cause } }))
    .toMatchObject({ failure: {
      _tag: "MissingRunnerFielders", recordIndex: 0,
      field: `play.runners.${bases.Second}.cause.fielders`,
      reason: "This runner part needs a fielder",
    } })
})

it("writes run marks, RBI marks and causes after credits", () => {
  expect(write({ [bases.Third]: {
    _tag: DestinationKind.enums.Home, credits: [],
    runMark: RunMark.enums.Unearned, rbi: RbiMark.enums.Credited,
    cause: { _tag: kinds.WildPitch, fielders: [] },
  } })).toEqual(Result.succeed("S.3-H(UR)(RBI)(WP)"))
  expect(write({ [bases.Third]: {
    _tag: DestinationKind.enums.Home, credits: [],
    runMark: RunMark.enums.TeamUnearned, rbi: RbiMark.enums.Denied,
    cause: { _tag: kinds.PassedBall, fielders: [] },
  } })).toEqual(Result.succeed("S.3-H(TUR)(NR)(PB)"))
  expect(write({ [bases.First]: {
    ...reached(bases.Second),
    cause: { _tag: kinds.StolenBase, base: bases.Second, fielders: [] },
  } })).toEqual(Result.succeed("S.1-2(SB2)"))
  expect(write({ [bases.Second]: {
    ...out(bases.Third), cause: {
      _tag: kinds.CaughtStealing, base: bases.Third,
      fielders: [positions.Pitcher, positions.ThirdBase],
    },
  } })).toEqual(Result.succeed("S.2X3(CS3(15))"))
})

it("writes only stated outcomes, even when a result implies a default", () => {
  expect(write({})).toEqual(Result.succeed("S"))
  expect(write({ [batterOrigin]: reached(bases.First) }))
    .toEqual(Result.succeed("S.B-1"))
})

it("writes the same text with or without order and removed force", () => {
  const credits = [credit(positions.Shortstop, positions.SecondBase)]
  const base = out(bases.Second, { credits })
  const expected = Result.succeed("S.1X2(64)")
  expect(write({ [bases.First]: base })).toEqual(expected)
  expect(write({ [bases.First]: out(bases.Second, { credits, order: 1 }) }))
    .toEqual(expected)
  const removed = out(bases.Second, { credits, forceRemovedAtOut: true })
  expect(write({ [bases.First]: removed })).toEqual(expected)
})
