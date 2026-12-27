import { expect, it } from "@effect/vitest"
import { Arbitrary, Array as Arr, Result, Schema } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin }
  from "../../src/domain/bases.ts"
import { ExportBatterPlay } from "../../src/domain/export-records.ts"
import { mainOutOrigins } from "../../src/domain/out-chain.ts"
import { BattedBallType, BatterResult, PlayMark, RbiMark, RunMark, RunnerPlayKind }
  from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventField } from "../../src/format/retrosheet/index.ts"
import { readCredits } from "../../tools/chadwick/credit-text.ts"
import { batterPlay, credit, home, out, reached, type EncodedBatterPlay,
  type EncodedOutcome }
  from "../support/encoded.ts"
import { success } from "../support/decisions.ts"
import { decoded } from "../support/issues.ts"
import { readPlay } from "./retrosheet-fixtures.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { Catcher, FirstBase, SecondBase, ThirdBase, Shortstop, LeftField } =
  FieldingPosition.enums
const marks = PlayMark.enums
const ball = BattedBallType.enums
const fielded = (more: Partial<EncodedBatterPlay>) =>
  batterPlay(BatterResult.enums.FieldedOut, "h1", more)
const firstOut = (positions: ReturnType<typeof credit>) =>
  out(Second, { credits: [positions] })
const ground = { battedBall: { type: ball.Ground },
  marks: [marks.DoublePlay] }
const cases = [
  { play: fielded({ ...ground, fielders: [SecondBase, FirstBase],
    runners: { [First]: firstOut(credit(Shortstop, SecondBase)) } }),
  expected: "64(1)3/G/DP" },
  { play: fielded({ ...ground, fielders: [Shortstop, FirstBase],
    runners: { [First]: firstOut(credit(FirstBase, Shortstop)) } }),
  expected: "36(1)3/G/DP" },
  { play: fielded({ marks: [marks.ForceOut], runners: {
    [First]: firstOut(credit(FirstBase, Shortstop)), [B]: reached(First),
  } }), expected: "36(1)/FO.B-1" },
  { play: fielded({ marks: [marks.ForceOut], runners: {
    [First]: firstOut(credit(FirstBase, Shortstop)), [B]: home(),
  } }), expected: "36(1)/FO.B-H" },
  { play: fielded({ battedBall: { type: ball.Ground },
    marks: [marks.TriplePlay],
    fielders: [SecondBase, FirstBase], runners: {
      [Second]: out(Third, { credits: [credit(ThirdBase)] }),
      [First]: firstOut(credit(ThirdBase, SecondBase)),
    } }), expected: "5(2)4(1)3/G/TP" },
  { play: fielded({ ...ground, fielders: [FirstBase],
    runners: { [First]: firstOut(credit(FirstBase, Shortstop)) } }),
  expected: "3/G/DP.1X2(36)" },
  { play: fielded({ ...ground, battedBall: { type: ball.Fly },
    fielders: [LeftField],
    runners: { [First]: firstOut(credit(LeftField, SecondBase)) } }),
  expected: "7/F/DP.1X2(74)" },
  { play: fielded({ ...ground, battedBall: { type: ball.Line },
    fielders: [ThirdBase], runners: {
      [Second]: out(Second, { credits: [credit(ThirdBase, SecondBase)] }),
    } }), expected: "5/L/DP.2X2(54)" },
  { play: fielded({ fielders: [Shortstop, FirstBase], runners: {
    [Second]: out(Third, { credits: [credit(Shortstop)] }),
    [First]: firstOut(credit(SecondBase, FirstBase)),
  } }), expected: "6(2)3.1X2(43)" },
  { play: fielded({ fielders: [SecondBase, SecondBase, FirstBase],
    runners: { [First]: firstOut(credit(Shortstop, SecondBase)) } }),
  expected: "64(1)443" },
  { play: fielded({ fielders: [Shortstop, FirstBase], runners: {
    [Second]: out(Third, { credits: [credit(Shortstop)] }),
    [First]: firstOut(credit(Shortstop)),
  } }), expected: "6(2)6(1)3" },
  { play: fielded({ fielders: [SecondBase, FirstBase], runners: {
    [Second]: out(Third, { credits: [credit(Shortstop)] }),
    [First]: firstOut(credit(Shortstop, Shortstop, SecondBase)),
  } }), expected: "6(2)664(1)3" },
  { play: fielded({ fielders: [FirstBase], runners: {
    [First]: firstOut(credit(FirstBase, Shortstop)),
    [B]: out(First, { credits: [credit(Shortstop, FirstBase)] }),
  } }), expected: "3.1X2(36);BX1(63)" },
]

it.each(cases)("writes $expected", ({ play, expected }) => {
  expect(encodeEventField(readPlay(play))).toEqual(Result.succeed(expected))
})

it.each([
  { [First]: firstOut(credit(FirstBase, Shortstop)) },
  { [First]: firstOut(credit(FirstBase, Shortstop)), [B]: out(First) },
])("refuses a chain with an uncredited batter out", (runners) => {
  const play = fielded({ battedBall: { type: ball.Ground }, runners })
  expect(encodeEventField(readPlay(play), 3)).toMatchObject({ failure: {
    _tag: "MissingBatterFielder", recordIndex: 3, field: "play.fielders",
  } })
})

const readBack = (play: EncodedBatterPlay) => {
  const written = success(encodeEventField(readPlay(play)))
  const read = success(readCredits(written))
  const origins = [Third, Second, First, B]
  for (const origin of origins) {
    const groups = read.groups.filter((group) => group.origin === origin)
      .map((group) => group.group)
    const batterGroup = origin === B &&
      Arr.isReadonlyArrayNonEmpty(play.fielders)
      ? [credit(...play.fielders)] : Arr.empty()
    expect(groups).toEqual([...batterGroup,
      ...play.runners[origin]?.credits ?? Arr.empty()])
  }
}

it.each(cases)("reads back every group from $expected", ({ play }) => {
  readBack(play)
})

const position = Arbitrary.schema(FieldingPosition)
const extraFielders = Arbitrary.schema(
  Schema.Array(FieldingPosition).check(Schema.isMaxLength(3)))

it.prop("reads back connected outs with arbitrary fielders and repeats",
  [position, position, position, extraFielders, extraFielders, extraFielders],
  ([start, leadPutout, nextPutout, leadAssist, nextAssist, batterAssist]) => {
    const play = fielded({
      fielders: [nextPutout, ...batterAssist],
      runners: {
        [Third]: out(PlateBase.enums.HomePlate, {
          credits: [credit(start, ...leadAssist, leadPutout)],
        }),
        [First]: firstOut(credit(leadPutout, ...nextAssist, nextPutout)),
      },
    })
    const written = success(encodeEventField(readPlay(play)))
    expect(written).toMatch(/\(3\).*\(1\)/u)
    readBack(play)
  })

it("keeps separate errors and causes on advances", () => {
  const fielders = [SecondBase, FirstBase]
  const credits = [credit(Shortstop, SecondBase)]
  const withError = fielded({ fielders, runners: { [First]: {
    ...out(Second),
    credits: [...credits, {
      handlers: [{ position: ThirdBase, madeError: true }],
      throwingError: false,
    }],
  } } })
  const withCause = fielded({ fielders, runners: { [First]: {
    ...out(Second, { credits }), cause: {
      _tag: RunnerPlayKind.enums.CaughtStealing, base: Second,
      fielders: [Shortstop, SecondBase],
    },
  } } })
  expect(encodeEventField(readPlay(withError)))
    .toEqual(Result.succeed("43.1X2(64)(E5)"))
  expect(encodeEventField(readPlay(withCause)))
    .toEqual(Result.succeed("43.1X2(64)(CS2(64))"))
})

const error = (position: FieldingPosition): EncodedOutcome["credits"][number] =>
  ({ handlers: [{ position, madeError: true }], throwingError: false })
const batterOut = (at: PlateBase, ...credits: EncodedOutcome["credits"]) =>
  out(at, { credits })
const runner36 = firstOut(credit(FirstBase, Shortstop))
const advanceCases = [
  { play: fielded({ marks: [marks.ForceOut, marks.DoublePlay], runners: {
    [First]: runner36, [B]: batterOut(Second, credit(Shortstop, FirstBase)),
  } }), expected: "36(1)/FO/DP.BX2(63)", chain: [First] },
  { play: fielded({ runners: {
    [First]: firstOut(credit(Shortstop, SecondBase)),
    [B]: batterOut(First, credit(SecondBase, FirstBase)),
  } }), expected: "64(1).BX1(43)", chain: [First] },
  { play: fielded({ runners: {
    [First]: runner36, [B]: batterOut(PlateBase.enums.HomePlate,
      credit(SecondBase, FirstBase, Catcher), error(Shortstop)),
  } }), expected: "36(1).BXH(432)(E6)", chain: [First] },
  { play: fielded({ marks: [marks.ForceOut],
    battedBall: { type: ball.Ground, location: "56" },
    runners: {
      [Second]: out(Third, { credits: [credit(ThirdBase)] }),
      [First]: { _tag: DestinationKind.enums.Home, credits: Arr.empty(),
        runMark: RunMark.enums.Unearned,
        rbi: RbiMark.enums.Denied },
      [B]: batterOut(Third, error(ThirdBase),
        credit(FirstBase, Catcher, ThirdBase)),
    } }), expected: "5(2)/G56/FO.1-H(UR)(NR);BX3(E5)(325)", chain: [Second] },
  { play: fielded({ runners: {
    [Third]: out(PlateBase.enums.HomePlate, {
      credits: [credit(FirstBase, Catcher)],
    }),
    [Second]: reached(Third), [First]: reached(Second),
    [B]: batterOut(First, credit(SecondBase)),
  } }), expected: "32(3).2-3;1-2;BX1(4)", chain: [Third] },
  { play: fielded({ runners: {
    [Second]: out(Third, { credits: [credit(ThirdBase)] }),
    [First]: firstOut(credit(ThirdBase, SecondBase)),
    [B]: batterOut(Second, credit(SecondBase, FirstBase)),
  } }), expected: "5(2)4(1).BX2(43)", chain: [Second, First] },
  { play: fielded({ runners: {
    [Second]: out(Third, { credits: [credit(ThirdBase)] }),
    [First]: firstOut(credit(Shortstop, SecondBase)),
    [B]: batterOut(Second, credit(SecondBase, FirstBase)),
  } }), expected: "5(2).1X2(64);BX2(43)", chain: [Second] },
]

it.each(advanceCases)("chains and writes $expected",
  ({ play, expected, chain }) => {
    const normalized = decoded(
      Schema.decodeUnknownResult(ExportBatterPlay)(play))
    expect(mainOutOrigins(normalized)).toEqual(chain)
    expect(encodeEventField(normalized)).toEqual(Result.succeed(expected))
    readBack(play)
  })

it.each([
  { runners: { [First]: runner36, [B]: batterOut(Second, error(Shortstop)) },
    tag: "MissingBatterFielder", field: "play.fielders" },
  { runners: { [First]: runner36, [B]: batterOut(Second,
    credit(Shortstop, FirstBase), {
      handlers: [...credit(Shortstop).handlers,
        { position: FirstBase, madeError: true }], throwingError: false,
    }) },
    tag: "OutAdvanceWithMixedCredit", field: `play.runners.${B}.credits` },
  { runners: { [B]: batterOut(Second, credit(Shortstop, FirstBase)) },
    tag: "MissingBatterFielder", field: "play.fielders" },
])("refuses $tag for an out advance", ({ runners, tag, field }) => {
  expect(encodeEventField(readPlay(fielded({ runners })), 3)).toMatchObject({
    failure: { _tag: tag, recordIndex: 3, field },
  })
})
