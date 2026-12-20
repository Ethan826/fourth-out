import { expect } from "@effect/vitest"
import { Array as Arr, Option, Result } from "effect"
import { oracleView } from "../features/step-oracle.ts"
import type { Stepped } from "./games.ts"
import { codesOf, thirdOutView } from "./resolved.ts"
import { view } from "./step.ts"

/** An actual value and its expected value, kept in row order. */
export type Comparison = readonly [unknown, unknown]

/** Compare every value with Vitest's equality in one assertion per game. */
export const compareChecks = (checks: ReadonlyArray<Comparison>) => {
  expect(checks.map(([actual]) => actual)).toEqual(checks.map(([, expected]) => expected))
}

/**
 * Asserts the plain scorer agrees with the step after every event: the
 * state's fields, and on a play each runner's resolved destination,
 * which crossings count, and the third out's runner and kind
 * (coordinator ruling R1, item 8).
 */
export const checkOracle = (rows: ReadonlyArray<Stepped>) => {
  const checks = Arr.empty<Comparison>()
  for (const row of rows) {
    checks.push([[row.event.ref, Result.isSuccess(row.result)],
      [row.event.ref, row.plainAfter !== undefined]])
    if (Result.isSuccess(row.result) && row.plainAfter !== undefined) {
      const applied = row.result.success
      checks.push([applied.after.status, row.plainAfter.status])
      const orders = row.ordersBefore
      checks.push([view(applied.after), oracleView(row.plainAfter, orders)])
      const play = Option.isSome(applied.resolution)
        ? { codes: codesOf(applied), thirdOut: thirdOutView(applied) }
        : undefined
      const plain = row.plainAfter.play
      checks.push([[row.event.ref, play], [row.event.ref, plain]])
    }
  }
  compareChecks(checks)
}
