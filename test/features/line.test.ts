import { describe, it } from "@effect/vitest"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { batterPlay, credit, home, out } from "../support/encoded.ts"
import { expectNormalized, expectNotDerivable, x, y, z } from "./line-cases.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { RightField, ThirdBase, Shortstop, SecondBase, FirstBase } =
  FieldingPosition.enums

const tagged = (crossing: boolean, ordered = false) =>
  batterPlay(BatterResult.enums.Single, "d5", {
    fielders: [RightField],
    runners: {
      [First]: out(Third, {
        credits: [credit(RightField, ThirdBase)],
        ...(ordered ? { order: 2 } : {}),
      }),
      ...(crossing ? { [Third]: home(ordered ? 1 : undefined) } : {}),
    },
  })

const forced = (crossing: boolean, marked = false) =>
  batterPlay(BatterResult.enums.FieldersChoice, "d5", {
    fielders: [Shortstop],
    marks: marked ? [PlayMark.enums.ForceOut] : [],
    runners: {
      [First]: out(Second, { credits: [credit(Shortstop, SecondBase)] }),
      ...(crossing ? { [Third]: home() } : {}),
    },
  })

const doublePlay = (crossing: boolean, ordered = false, explicit = false) =>
  batterPlay(BatterResult.enums.FieldedOut, "d4", {
    fielders: [FirstBase],
    marks: [PlayMark.enums.DoublePlay],
    runners: {
      [First]: out(Second, {
        credits: [credit(FirstBase, Shortstop)],
        ...(ordered ? { order: 3 } : {}),
      }),
      ...(crossing ? { [Third]: home(ordered ? 2 : undefined) } : {}),
      ...(ordered ? { [B]: out(First, { credits: [credit(FirstBase)], order: 1 }) } : {}),
      ...(explicit ? { [B]: out(First, { credits: [credit(FirstBase)] }) } : {}),
    },
  })

const throwToFirst = (crossing: boolean) =>
  batterPlay(BatterResult.enums.FieldedOut, "d4", {
    fielders: [RightField, FirstBase],
    runners: crossing ? { [Third]: home() } : {},
  })

describe("F4: the line states its counted crossings", () => {
  it("P: orders crossing before the third out", () => {
    expectNormalized(y, tagged(true), [Third, First], tagged(true, true), "1-0")
    // The same crossing written after the out must move before it.
    expectNormalized(y, tagged(true), [First, Third], tagged(true, true), "1-0")
  })
  it("Q: an unlisted runner remains unstated", () => {
    expectNormalized(y, tagged(false), [First], tagged(false), "0-0")
  })
  it("F: no run listed, force mark kept", () => {
    expectNormalized(y, forced(false, true), [First], forced(false, true), "0-0")
  })
  it("F0: cannot count a run through a force", () => {
    expectNotDerivable(y, forced(true), [First, Third])
  })
  it("R: no force flag inferred", () => {
    expectNormalized(y, forced(false), [First], forced(false), "0-0")
  })
  it("M1: batter's implicit out removes the force", () => {
    expectNormalized(x, doublePlay(true), [B, First, Third],
      doublePlay(true, true), "1-0")
  })
  it("M2: batter out before first is third out", () => {
    expectNotDerivable(x, doublePlay(true), [First, B, Third])
  })
  it("M2 without crossing remains unordered", () => {
    expectNormalized(x, doublePlay(false, false, true), [First, B],
      doublePlay(false, false, true), "0-0")
  })
  it.each([[B, First], [First, B]])("M1c and M2c normalize to Mc (%s)", (...listed) => {
    const mc = doublePlay(false, false, true)
    expectNormalized(x, mc, listed, mc, "0-0")
  })
  it("T0: batter out remains implicit", () => {
    expectNormalized(z, throwToFirst(false), [B], throwToFirst(false), "0-0")
  })
  it("T1: cannot infer batter touched first", () => {
    expectNotDerivable(z, throwToFirst(true), [B, Third])
  })
})
