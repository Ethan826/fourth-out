import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import {
  BatterResult, PlayMark, RbiMark, RunMark, RunnerPlayKind, RunnerPlayTiming,
} from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { AssertedBatterMismatch, step, TooManyOuts } from "../../src/features/step.ts"
import { batterPlay, home, out, reached, runnerPlay, credit } from "../support/encoded.ts"
import { after, at, playerId, typed } from "../support/step.ts"
import {
  expectNormalized, expectNotDerivable, lineOf, normalize, ref, x, y,
} from "./line-cases.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { Catcher, ThirdBase } = FieldingPosition.enums
const between = RunnerPlayTiming.enums.BetweenPitches
const steal = {
  _tag: RunnerPlayKind.enums.StolenBase, base: Second, fielders: [],
}
const caught = {
  _tag: RunnerPlayKind.enums.CaughtStealing,
  base: PlateBase.enums.HomePlate, fielders: [Catcher, ThirdBase],
}

const loaded = after(x, at("5@A#0", batterPlay(BatterResult.enums.Single, "d4", {
  runners: { [First]: reached(Second) },
})))
const loadedTwoOut = after(loaded, at("6@A#0", batterPlay(
  BatterResult.enums.Strikeout, "d5",
)))

it("single, strikeout and SB2 preserve their stated records", () => {
  const single = batterPlay(BatterResult.enums.Single, "d4", {
    runners: { [First]: reached(Second) },
  })
  const strikeout = batterPlay(BatterResult.enums.Strikeout, "d4")
  const stolen = runnerPlay([steal], between)
  expectNormalized(x, single, [First], single, "0-0")
  expectNormalized(x, strikeout, [B], strikeout, "0-0")
  expectNormalized(x, stolen, [First], stolen, "0-0")
})

it("an out and crossing before the third out remain unordered", () => {
  const play = batterPlay(BatterResult.enums.Single, "d4", {
    runners: { [First]: out(Third), [Third]: home() },
  })
  expectNormalized(x, play, [First, Third], play, "1-0")
})

it("home run awards stay implicit before the third out", () => {
  const play = batterPlay(BatterResult.enums.HomeRun, "d4")
  expectNormalized(x, play, [], play, "3-0")
})

it("runner parts supply outs, and stated outcomes override their destination", () => {
  const play = runnerPlay([caught, steal], between, { [First]: home() })
  const expected = runnerPlay([caught, steal], between, {
    [Third]: out(PlateBase.enums.HomePlate, {
      credits: [credit(Catcher, ThirdBase)], order: 2,
    }),
    [First]: home(1),
  })
  expectNormalized(y, play, [Third, First], expected, "1-0")
})

it("multiple crossings move before the third out with contiguous orders", () => {
  const wildPitch = { _tag: RunnerPlayKind.enums.WildPitch, fielders: [] }
  const runners = {
    [Third]: { ...home(), runMark: RunMark.enums.Unearned, cause: wildPitch },
    [Second]: { ...home(), rbi: RbiMark.enums.Denied },
    [First]: out(Third, { credits: [credit(ThirdBase)] }),
    [B]: reached(First),
  }
  const play = batterPlay(BatterResult.enums.Single, "d6", {
    runners, alongside: [wildPitch],
  })
  const expected = batterPlay(BatterResult.enums.Single, "d6", {
    alongside: [wildPitch],
    runners: {
      ...runners,
      [Third]: {
        _tag: DestinationKind.enums.Home, credits: [], order: 1,
        runMark: RunMark.enums.Unearned, cause: wildPitch,
      },
      [Second]: {
        _tag: DestinationKind.enums.Home, credits: [], order: 2,
        rbi: RbiMark.enums.Denied,
      },
      [First]: out(Third, { credits: [credit(ThirdBase)], order: 3 }),
    },
  })
  expectNormalized(loadedTwoOut, play, [Third, First, B, Second], expected, "2-0")
})

it("force removal depends on which forced runner is put out first", () => {
  const play = batterPlay(BatterResult.enums.FieldersChoice, "d5", {
    marks: [PlayMark.enums.DoublePlay],
    runners: { [First]: out(Second), [Second]: out(Third), [Third]: home() },
  })
  const expected = { ...play, runners: {
    [First]: out(Second, { order: 1 }), [Second]: out(Third, { order: 3 }),
    [Third]: home(2),
  } }
  expectNormalized(loaded, play, [First, Second, Third], expected, "1-0")
  expectNotDerivable(loaded, play, [Second, First, Third])
})

it("an award crossing must be listed", () => {
  const play = batterPlay(BatterResult.enums.Walk, "d6", {
    runners: { [First]: out(Third) },
  })
  expectNotDerivable(loadedTwoOut, play, [First])
  const listed = { ...play, runners: { ...play.runners, [Third]: home() } }
  const expected = { ...play, runners: {
    [First]: out(Third, { order: 2 }), [Third]: home(1),
  } }
  expectNormalized(loadedTwoOut, listed, [First, Third], expected, "1-0")
})

it("asserted batter comes from the line, and replay names the mismatch", () => {
  const play = batterPlay(BatterResult.enums.Single, "d6", {
    runners: { [First]: reached(Second) },
  })
  const actual = normalize(y, lineOf(y, play, [First], "d6"))
  expect(actual).toEqual(Result.succeed(typed(play)))
  const replay = Result.flatMap(actual, (event) =>
    step(y, { event, ref, versions: [ref.version] }))
  expect(replay).toEqual(Result.fail(new AssertedBatterMismatch({
    event: ref, stated: playerId("d6"), expected: playerId("d5"),
  })))
})

it("four outs are returned unordered for replay to refuse", () => {
  const play = batterPlay(BatterResult.enums.FieldedOut, "d5", {
    marks: [PlayMark.enums.DoublePlay],
    runners: { [First]: out(Second), [Third]: home() },
  })
  const actual = normalize(y, lineOf(y, play, [B, First, Third]))
  expect(actual).toEqual(Result.succeed(typed(play)))
  const replay = Result.flatMap(actual, (event) =>
    step(y, { event, ref, versions: [ref.version] }))
  expect(replay).toEqual(Result.fail(new TooManyOuts({ event: ref, outs: 4 })))
})
