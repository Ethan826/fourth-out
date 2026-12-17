import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { out, play } from "../support/plays.ts"
import { lastApplied } from "../support/step.ts"

it("accepts a force mark when the unordered third out's kind is open", () => {
  const event = play(BatterResult.enums.FieldedOut, "d1", {
    runners: {
      [RunnerOrigin.enums.Batter]: out(Base.enums.First),
      [Base.enums.Second]: out(Base.enums.Third),
    },
    marks: [PlayMark.enums.ForceOut],
  })
  const done = lastApplied({ outs: 1, bases: { [Base.enums.Second]: "d5" } },
    event)
  expect(Option.flatMap(done.resolution, (each) => each.thirdOut))
    .toEqual(Option.some({ origin: Option.none(), kind: Option.none() }))
})
