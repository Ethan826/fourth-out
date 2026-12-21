import { expect, it } from "@effect/vitest"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { BattedBallType, BatterResult, PlayMark }
  from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { credit, out, home, reached, batterPlay } from "../support/encoded.ts"
import { complete, extend, incomplete, ledgerOf, projected } from "../support/export.ts"
import { eventRef } from "../support/step.ts"
import { prefixX, onPrefixX } from "../support/worked/section-13-9.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { Catcher, CenterField, FirstBase, SecondBase, Shortstop, ThirdBase } =
  FieldingPosition.enums
const result = BatterResult.enums.FieldedOut

it.each([
  { play: batterPlay(result, "d4", {
    fielders: [SecondBase, FirstBase],
    runners: {
      [First]: out(Second, { credits: [credit(Shortstop, SecondBase)] }),
    },
  }), expected: "64(1)3" },
  { play: batterPlay(result, "d4", {
    marks: [PlayMark.enums.ForceOut], runners: {
      [First]: out(Second, { credits: [credit(FirstBase, Shortstop)] }),
      [B]: reached(First),
    },
  }), expected: "36(1)/FO.B-1" },
])("projects $expected with the chained runner first", ({ play, expected }) => {
  const exported = projected(extend(prefixX, play))
  complete(exported)
  expect(exported.text).toContain(`,${expected}\n`)
})

it("checks a third-out double play with a run against the chain order", () => {
  const play = batterPlay(result, "d4", {
    fielders: [Shortstop, FirstBase], marks: [PlayMark.enums.DoublePlay],
    battedBall: { type: BattedBallType.enums.Ground },
    runners: {
      [B]: out(First, { order: 1 }),
      [Third]: home(2),
      [First]: out(Second, {
        order: 3, credits: [credit(FirstBase, Shortstop)],
      }),
    },
  })
  const exported = projected(extend(prefixX, play))
  incomplete(exported)
  expect(exported.projection.leftOut).toEqual([{
    event: eventRef("5@A#0"), reason: LeftOutReason.enums.ReimportRefused,
  }])
  expect(exported.text).not.toContain("36(1)3/G/DP")
})

it("keeps the scorer's separate batter credits on M2", () => {
  expect(projected(onPrefixX.M2).text).toContain("3/DP.1X2(36);BX1(63)")
})

it("projects a run with the batter tagged out at third", () => {
  const ledger = ledgerOf(
    batterPlay(BatterResult.enums.Double, "d1", { fielders: [CenterField] }),
    batterPlay(BatterResult.enums.Strikeout, "d2"),
    batterPlay(BatterResult.enums.Single, "d3", {
      fielders: [CenterField], runners: { [Second]: reached(Second) },
    }),
    batterPlay(result, "d4", {
      marks: [PlayMark.enums.ForceOut], runners: {
        [Second]: out(Third, { credits: [credit(ThirdBase)], order: 1 }),
        [First]: home(2),
        [B]: out(Third, { credits: [credit(FirstBase, Catcher, ThirdBase)],
          order: 3 }),
      },
    }),
  )
  const exported = projected(ledger)
  complete(exported)
  expect(exported.text).toContain(",5(2)/FO.1-H;BX3(325)\n")
})

it("refuses a run when the written batter advance is the third out", () => {
  const ledger = ledgerOf(
    batterPlay(BatterResult.enums.Single, "d1", { fielders: [CenterField] }),
    batterPlay(BatterResult.enums.Single, "d2", {
      fielders: [CenterField], runners: { [First]: reached(Second) },
    }),
    batterPlay(BatterResult.enums.Single, "d3", {
      fielders: [CenterField],
      runners: { [First]: reached(Second), [Second]: reached(Third) },
    }),
    batterPlay(result, "d4", {
      runners: {
        [Second]: out(Third, { credits: [credit(ThirdBase)], order: 1 }),
        [B]: out(First, { credits: [credit(SecondBase, FirstBase)], order: 2 }),
        [Third]: home(3),
        [First]: out(Second, {
          credits: [credit(Shortstop, SecondBase)], order: 4,
        }),
      },
    }),
  )
  // The recorded tag ends the inning. The written order ends it at first.
  const exported = projected(ledger)
  incomplete(exported)
  expect(exported.projection.leftOut).toEqual([{
    event: eventRef("5@A#0"), reason: LeftOutReason.enums.ReimportRefused,
  }])
  expect(exported.text).not.toContain("5(2).3-H;1X2(64);BX1(43)")
})
