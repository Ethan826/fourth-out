// The generated games reach the cases coordinator ruling R8 adds: two
// crossings stated out of the order of the bases, refused as RunnerPassed
// (F1); and a strikeout at an unknown count whose batter is refused by the
// strike that left the count unknown, where the bases and outs before the
// play would have let him run (F2). Each case has its own 25 fixed
// scripts, built as in ./step-coverage.test.ts from other first seeds,
// so that each test stays well under a second; every game is checked
// against the oracle.
import { describe, expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { Base, DestinationKind } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { checkOracle, checkRows } from "../support/game-checks.ts"
import { parkMiller, playScript, type Stepped } from "../support/games.ts"

/** The largest script number. */
const largest = 1_000_000

/**
 * Twenty-five fixed scripts of 120 events, from the Park–Miller stream,
 * the first game seeded with `first`.
 */
const sweepFrom = (first: number) =>
  Array.from({ length: 25 }, (_, game) => {
    let seed = parkMiller(game + first)
    return Array.from({ length: 120 }, () => {
      seed = parkMiller(seed)
      return seed % largest
    })
  })

/** How many rows of the checked games of a sweep meet a test. */
const countIn = (first: number, meets: (row: Stepped) => boolean) =>
  sweepFrom(first).reduce((total, script) => {
    const rows = playScript(script)
    checkRows(rows)
    checkOracle(rows)
    return total + rows.filter(meets).length
  }, 0)

/** The stated outcomes of a row's play, by origin, if it is a play. */
const statedOf = (
  row: Stepped,
): Partial<Record<string, Option.Option<RunnerOutcome>>> => {
  const event = row.event.event
  return Predicate.isTagged(event, GameEventKind.enums.BatterPlay) ||
    Predicate.isTagged(event, GameEventKind.enums.RunnerPlay)
    ? event.runners
    : {}
}

/** Whether a row's play states a crossing for an origin. */
const crosses = (row: Stepped, origin: string) =>
  Option.exists(statedOf(row)[origin] ?? Option.none(), (each) =>
    Predicate.isTagged(each, DestinationKind.enums.Home),
  )

/** Whether a row is refused as one crossing before the runner ahead's. */
const crossedOutOfOrder = (row: Stepped) => {
  if (!Result.isFailure(row.result)) return false
  const failure = row.result.failure
  return (
    Predicate.isTagged(failure, "RunnerPassed") &&
    crosses(row, failure.origin) &&
    crosses(row, failure.passed)
  )
}

/**
 * Whether a row is a strikeout at an unknown count refused as
 * BatterMayNotRun, where first base and the outs before it would have
 * let the batter run.
 */
const refusedByItsPitch = (row: Stepped) => {
  const event = row.event.event
  const plate = row.before.plateAppearance
  const free =
    Option.isNone(row.before.bases[Base.enums.First]) || row.before.outs === 2
  return (
    Predicate.isTagged(event, GameEventKind.enums.BatterPlay) &&
    event.result === BatterResult.enums.Strikeout &&
    Result.isFailure(row.result) &&
    Predicate.isTagged(row.result.failure, "BatterMayNotRun") &&
    plate.pending === PendingResult.enums.Open &&
    Option.isNone(plate.count) &&
    free
  )
}

describe("the generated games reach the cases ruling R8 adds", () => {
  it("two crossings stated out of order, refused", () => {
    expect(countIn(1000, crossedOutOfOrder)).toBeGreaterThan(0)
  })

  it("a strikeout at an unknown count refused by its pitch", () => {
    expect(countIn(1025, refusedByItsPitch)).toBeGreaterThan(0)
  })
})
