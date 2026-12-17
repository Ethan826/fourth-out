// The plain scorer of ./step-oracle.ts and the step agree on the cases of
// coordinator ruling R3, items F1 and F2, which generated games reach
// only rarely: an observed count with no recorded pitch, and an unforced
// runner's stated destination on a live-ball walk.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { step } from "../../src/features/step.ts"
import { orders } from "../support/games.ts"
import {
  ball,
  observed,
  out,
  play,
  reached,
  strikeout,
  walk,
} from "../support/plays.ts"
import { at, seeded, typed, view, type Seed } from "../support/step.ts"
import { oracleStep, oracleView, opening, type Plain } from "./step-oracle.ts"

/** The oracle's state for a seed that sets only runners. */
const plainOf = (seed: Seed): Plain => ({
  ...opening,
  bases: [
    seed.bases?.[Base.enums.First],
    seed.bases?.[Base.enums.Second],
    seed.bases?.[Base.enums.Third],
  ],
})

/**
 * Both scorers' views after the events, or a marker at the first event
 * either one refuses.
 */
const bothAfter = (seed: Seed, events: ReadonlyArray<EncodedGameEvent>) => {
  let state = seeded(seed)
  let plain: Plain | undefined = plainOf(seed)
  let stepRefused = false
  for (const [index, each] of events.entries()) {
    const result = step(state, at(`${String(index + 2)}@A#0`, each))
    if (Result.isSuccess(result)) state = result.success.after
    else stepRefused = true
    plain = plain && oracleStep(plain, orders, typed(each))
  }
  return {
    step: stepRefused ? "step stopped" : view(state),
    oracle: plain === undefined ? "step stopped" : oracleView(plain, orders),
  }
}

const onSecond: Seed = { bases: { [Base.enums.Second]: "d6" } }
const onThird: Seed = { bases: { [Base.enums.Third]: "d7" } }
const hitByPitch = (runners: object) =>
  play(BatterResult.enums.HitByPitch, "d1", { runners })

describe("the plain scorer agrees with the step (ruling R3)", () => {
  it.each<readonly [string, Seed, ReadonlyArray<EncodedGameEvent>]>([
    ["an observed 3-2, then a walk", {}, [observed(3, 2), walk("d1")]],
    ["an observed 3-2, a strikeout", {}, [observed(3, 2), strikeout("d1")]],
    ["a ball, an observed 3-2, a walk", {}, [ball, observed(3, 2), walk("d1")]],
    [
      "a walk, the batter out at second, the runner back to first",
      onSecond,
      [
        walk("d1", {
          runners: {
            [Base.enums.Second]: reached(Base.enums.First),
            [RunnerOrigin.enums.Batter]: out(Base.enums.Second),
          },
        }),
      ],
    ],
    [
      "a walk, the runner on third back to second",
      onThird,
      [
        walk("d1", {
          runners: { [Base.enums.Third]: reached(Base.enums.Second) },
        }),
      ],
    ],
    [
      "a hit batter, the unforced runner on second to third",
      onSecond,
      [hitByPitch({ [Base.enums.Second]: reached(Base.enums.Third) })],
    ],
  ])("%s", (_, seed, events) => {
    const { step: stepped, oracle } = bothAfter(seed, events)
    expect(stepped).toEqual(oracle)
  })
})
