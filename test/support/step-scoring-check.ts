import { expect } from "@effect/vitest"
import { Option, Result } from "effect"
import { actualState, expectedState } from "../features/step-oracle-snapshot.ts"
import type { Stepped } from "./games.ts"
import { codesOf, thirdOutView } from "./resolved.ts"

/** The full state and resolution agree, including runner references (8.1). */
export const checkScoring = (rows: ReadonlyArray<Stepped>) => {
  for (const { event, result, scoredAfter, givenAfter, givenBefore } of rows) {
    expect(givenAfter).toBe(givenBefore)
    if (Result.isFailure(result)) {
      expect(result.failure.event).toEqual(event.ref)
      expect(scoredAfter).toBeUndefined()
      continue
    }
    if (scoredAfter === undefined) expect.unreachable("oracle refused")
    const { after, resolution } = result.success
    expect(actualState(after)).toEqual(expectedState(scoredAfter))
    const resolved = Option.isSome(resolution)
      ? {
          codes: codesOf(result.success),
          thirdOut: thirdOutView(result.success),
        }
      : undefined
    expect(resolved).toEqual(scoredAfter.plain.play)
  }
}
