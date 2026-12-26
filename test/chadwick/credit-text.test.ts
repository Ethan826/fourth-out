import { assert, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { RunnerOrigin } from "../../src/domain/bases.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { readCredits } from "../../tools/chadwick/credit-text.ts"

it("carries the previous putout into the second run of 64(1)3", () => {
  const credits = readCredits("64(1)3")
  assert(Result.isSuccess(credits))
  const { Shortstop, SecondBase, FirstBase } = FieldingPosition.enums
  const fields = (positions: ReadonlyArray<FieldingPosition>) => ({
    handlers: positions.map((position) => ({ position, madeError: false })),
    throwingError: false,
  })
  expect(credits.success.groups).toEqual([
    { origin: RunnerOrigin.enums.First, advance: false,
      group: fields([Shortstop, SecondBase]) },
    { origin: RunnerOrigin.enums.Batter, advance: false,
      group: fields([SecondBase, FirstBase]) },
  ])
})

it.each(["W+CS2()+PO3(Z)", "S.B-1();2-3(Z)"])(
  "reports the first empty group in %s", (text) => {
    expect(readCredits(text)).toMatchObject({
      failure: { detail: "emptyGroup" },
    })
  },
)
