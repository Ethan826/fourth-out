import { expect, it } from "@effect/vitest"
import { Array as Arr, Schema } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { ExportBatterPlay } from "../../src/domain/export-records.ts"
import { mainOutOrigins } from "../../src/domain/out-chain.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { batterPlay, credit, out, reached, type EncodedOutcome }
  from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"

const { First, Second, Third } = Base.enums
const { Catcher, FirstBase, SecondBase, ThirdBase, Shortstop } =
  FieldingPosition.enums
const decode = Schema.decodeUnknownResult(ExportBatterPlay)

const runners = {
  [Third]: out(PlateBase.enums.HomePlate, { credits: [credit(Catcher)] }),
  [Second]: out(Third, { credits: [credit(Catcher, ThirdBase)] }),
  [First]: out(Second, { credits: [credit(ThirdBase, SecondBase)] }),
}

it("chains from the lead runner through the trailing runner", () => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d1", { runners })
  expect(mainOutOrigins(decoded(decode(play)))).toEqual([Third, Second, First])
})

it("rejects the entire chain if the batter's fielders do not connect", () => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d1", {
    runners, fielders: [Shortstop, FirstBase],
  })
  expect(mainOutOrigins(decoded(decode(play)))).toEqual([])
})

it("keeps the scorer's credits on the batter's stated out", () => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d1", {
    fielders: [SecondBase, FirstBase],
    runners: { ...runners, [RunnerOrigin.enums.Batter]: out(First, {
      credits: [credit(Shortstop, FirstBase)],
    }) },
  })
  expect(mainOutOrigins(decoded(decode(play)))).toEqual([])
})

it("chains the runner when the batter's credited out is an advance", () => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d1", {
    runners: {
      [First]: out(Second, { credits: [credit(FirstBase, Shortstop)] }),
      [RunnerOrigin.enums.Batter]: out(Second, {
        credits: [credit(Shortstop, FirstBase)],
      }),
    },
  })
  expect(mainOutOrigins(decoded(decode(play)))).toEqual([First])
})

it("keeps M2's main fielders and separate batter out", () => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d1", {
    fielders: [FirstBase],
    runners: {
      [First]: out(Second, { credits: [credit(FirstBase, Shortstop)] }),
      [RunnerOrigin.enums.Batter]: out(First, {
        credits: [credit(Shortstop, FirstBase)],
      }),
    },
  })
  expect(mainOutOrigins(decoded(decode(play)))).toEqual(Arr.empty())
})

const errorGroup: EncodedOutcome["credits"][number] = {
  handlers: [{ position: Shortstop, madeError: true }], throwingError: true,
}

it.each([
  { credits: [errorGroup], expected: [Third, Second, First] },
  { credits: [credit(Shortstop), errorGroup], expected: [] },
  { credits: [errorGroup, credit(Shortstop)], expected: [] },
])("chains only when the batter has no clean credit group", (item) => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d1", {
    runners: { ...runners, [RunnerOrigin.enums.Batter]: {
      ...reached(Second), credits: item.credits,
    } },
  })
  expect(mainOutOrigins(decoded(decode(play)))).toEqual(item.expected)
})
