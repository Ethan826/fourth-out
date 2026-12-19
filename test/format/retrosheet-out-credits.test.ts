import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, BattedBallType, RbiMark, RunMark, RunnerPlayKind }
  from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventField, encodeEventFile }
  from "../../src/format/retrosheet/index.ts"
import { batterPlay, credit, out, reached, type EncodedPart }
  from "../support/encoded.ts"
import { between } from "../support/plays.ts"
import { playRecord, readPlay } from "./retrosheet-fixtures.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { Pitcher, Catcher, FirstBase, SecondBase, ThirdBase, Shortstop } =
  FieldingPosition.enums
const results = BatterResult.enums
const kinds = RunnerPlayKind.enums

it.each([
  { play: batterPlay(results.Strikeout, "h1", {
    runners: { [B]: out(First) },
  }), expected: "K.BX1" },
  { play: batterPlay(results.FieldedOut, "h1", {
    fielders: [SecondBase, FirstBase],
    battedBall: { type: BattedBallType.enums.Ground },
    runners: { [B]: out(First) },
  }), expected: "43/G.BX1" },
  { play: between([{ _tag: kinds.CaughtStealing, base: Second,
    fielders: [Catcher, Shortstop] }], { [First]: out(Second) }),
  expected: "CS2(26).1X2" },
  { play: batterPlay(results.Single, "h1", {
    runners: { [Second]: { ...out(Third), cause: {
      _tag: kinds.CaughtStealing, base: Third, fielders: [Pitcher, ThirdBase],
    } } },
  }), expected: "S.2X3(CS3(15))" },
])("writes $expected with credits elsewhere", ({ play, expected }) => {
  expect(encodeEventField(readPlay(play))).toEqual(Result.succeed(expected))
})

it("refuses an uncredited runner out at its record index", () => {
  const missing = playRecord({ play: batterPlay(results.Single, "h1", {
    runners: { [First]: out(Second) },
  }) })
  expect(encodeEventFile([playRecord(), playRecord(), playRecord(), missing]))
    .toMatchObject({ failure: { _tag: "MissingOutFielders", recordIndex: 3,
      field: `play.runners.${First}.credits` } })
})

it("refuses an uncredited batter out following a hit", () => {
  const play = batterPlay(results.Single, "h1", {
    fielders: [FieldingPosition.enums.RightField],
    runners: { [B]: out(Second) },
  })
  expect(encodeEventField(readPlay(play))).toMatchObject({ failure: {
    _tag: "MissingOutFielders", recordIndex: 0,
    field: `play.runners.${B}.credits`,
  } })
})

const cs: EncodedPart = {
  _tag: kinds.CaughtStealing, base: Second, fielders: [],
}
const po: EncodedPart = { _tag: kinds.Pickoff, base: First, fielders: [] }
const pocs: EncodedPart = {
  _tag: kinds.PickoffCaughtStealing, base: Second, fielders: [],
}
const error = (position: FieldingPosition, throwingError = false) => ({
  handlers: [{ position, madeError: true }] as const, throwingError,
})
const canceled = {
  handlers: [{ position: Catcher, madeError: false },
    { position: SecondBase, madeError: true }] as const, throwingError: false,
}
const safe = { ...reached(Third), credits: [canceled] }

it.each([
  { play: between([cs], { [First]: safe }), expected: "CS2(2E4).1-3" },
  { play: between([po], { [First]: {
    _tag: DestinationKind.enums.Home,
    credits: [error(Pitcher), error(FirstBase, true)],
    runMark: RunMark.enums.Unearned, rbi: RbiMark.enums.Denied,
  } }), expected: "PO1(E1).1-H(E3/TH)(UR)(NR)" },
  { play: between([pocs], { [First]: {
    ...reached(Second), credits: [{
      handlers: [...credit(Pitcher, FirstBase).handlers,
        { position: SecondBase, madeError: true }],
      throwingError: false,
    }],
  }, [Third]: { _tag: DestinationKind.enums.Home, credits: [],
    runMark: RunMark.enums.Unearned } }),
  expected: "POCS2(13E4).3-H(UR);1-2" },
  { play: batterPlay(results.Strikeout, "h1", {
    alongside: [cs], runners: { [First]: safe },
  }), expected: "K+CS2(2E4).1-3" },
  { play: between([cs], { [First]: { ...safe,
    credits: [error(ThirdBase), credit(Shortstop), canceled, error(FirstBase)],
  } }), expected: "CS2(2E4).1-3(E5)(6)(E3)" },
])("moves the first error group into $expected", ({ play, expected }) => {
  expect(encodeEventField(readPlay(play))).toEqual(Result.succeed(expected))
})

it("refuses a missing part credit when another runner has an error", () => {
  const play = between([cs], {
    [First]: reached(Second), [Second]: safe,
  })
  expect(encodeEventField(readPlay(play))).toMatchObject({ failure: {
    _tag: "MissingRunnerFielders", recordIndex: 0,
    field: "play.parts[0].fielders",
  } })
})
