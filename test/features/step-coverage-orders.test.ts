// The generated games reach the cases coordinator ruling R8 adds: two
// crossings stated out of the order of the bases, refused as RunnerPassed
// (F1); and a strikeout at an unknown count whose batter is refused by the
// strike that left the count unknown, where the bases and outs before the
// play would have let him run (F2). Each case has its own 25 fixed
// scripts, built as in ./step-coverage.test.ts from other first seeds,
// so that each test stays well under a second; every game is checked
// against the oracle.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Result } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind, type EncodedGameEvent } from "../../src/domain/events.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { checkOracle, checkRows } from "../support/game-checks.ts"
import { checkOracleReference, checkRowsReference } from "../support/game-checks-reference.ts"
import { parkMiller, playScript, refAt, refAtReference, type Stepped } from "../support/games.ts"
import { strikeout, walk } from "../support/plays.ts"
import { success } from "../support/resolved.ts"
import { playerId } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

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

it("checks the same fixed rows as the reference, including failures", () => {
  const script = sweepFrom(1000)[0] ?? expect.unreachable("missing script")
  const rows = playScript(script)
  expect(script.map((_, index) => refAt(index)))
    .toEqual(script.map((_, index) => refAtReference(index)))
  const checked = (check: (rows: ReadonlyArray<Stepped>) => void, input: ReadonlyArray<Stepped>) =>
    Result.try({ try: () => { check(input); return input }, catch: () => "check failed" })
  expect(checked(checkRows, rows)).toEqual(checked(checkRowsReference, rows))
  expect(checked(checkRows, rows)).toEqual(Result.succeed(rows))
  expect(checked(checkOracle, rows)).toEqual(checked(checkOracleReference, rows))
  expect(checked(checkOracle, rows)).toEqual(Result.succeed(rows))
  const row = rows[0] ?? expect.unreachable("missing row")
  const mutated = [{ ...row, givenAfter: "changed state" }]
  expect(checked(checkRows, mutated)).toEqual(checked(checkRowsReference, mutated))
  expect(checked(checkRows, mutated)).toEqual(Result.fail("check failed"))
  const mismatched = [{ ...row, plainAfter: Result.isSuccess(row.result)
    ? undefined : row.plainBefore }]
  expect(checked(checkOracle, mismatched)).toEqual(checked(checkOracleReference, mismatched))
  expect(checked(checkOracle, mismatched)).toEqual(Result.fail("check failed"))
})

/** A single event whose original row passes both sets of checks. */
const checkedRow = (event: EncodedGameEvent) => {
  const rows = playScript(Arr.empty(), { setup: boxFourSetup, prefix: [event] })
  checkRows(rows)
  checkRowsReference(rows)
  checkOracle(rows)
  checkOracleReference(rows)
  return rows[0] ?? expect.unreachable("missing row")
}

/** A successful walk with a runner on first and the oracle's play. */
const walkedRow = () => {
  const row = checkedRow(walk("d1"))
  const applied = success(row.result)
  const plain = row.plainAfter ?? expect.unreachable("missing oracle state")
  const play = plain.play ?? expect.unreachable("missing oracle play")
  const runner = applied.after.bases[Base.enums.First]
  expect(Option.isSome(runner)).toBe(true)
  return { row, applied, plain, play, runner }
}

const rejectsRow = (row: Stepped) => {
  expect(() => { checkRows([row]) }).toThrow()
  expect(() => { checkRowsReference([row]) }).toThrow()
}

const rejectsOracle = (row: Stepped) => {
  expect(() => { checkOracle([row]) }).toThrow()
  expect(() => { checkOracleReference([row]) }).toThrow()
}

describe("the batched checks fail with their reference on", () => {
  it("a refusal for another event", () => {
    const row = checkedRow(strikeout("d2"))
    expect(Result.isFailure(row.result)).toBe(true)
    rejectsRow({ ...row, event: { ...row.event, ref: refAt(1) } })
  })

  it("a play without a resolution", () => {
    const { row, applied } = walkedRow()
    rejectsRow({ ...row, result: Result.succeed({
      ...applied, resolution: Option.none(),
    }) })
  })

  it("a runner on two bases", () => {
    const { row, applied, runner } = walkedRow()
    const after = { ...applied.after, bases: {
      ...applied.after.bases, [Base.enums.Second]: runner,
    } }
    rejectsRow({ ...row, result: Result.succeed({ ...applied, after }) })
  })

  it("a runner outside the lineup", () => {
    const { row, applied, runner } = walkedRow()
    const outsider = Option.map(runner, (each) => ({
      ...each, player: playerId("outside-lineup"),
    }))
    const after = { ...applied.after, bases: {
      ...applied.after.bases, [Base.enums.First]: outsider,
    } }
    rejectsRow({ ...row, result: Result.succeed({ ...applied, after }) })
  })

  it("another status", () => {
    const { row, plain } = walkedRow()
    rejectsOracle({ ...row, plainAfter: { ...plain, status: {
      _tag: GameStatusTag.enums.GameEnded, reason: GameEndReason.enums.Regulation,
    } } })
  })

  it("another view", () => {
    const { row, plain } = walkedRow()
    rejectsOracle({ ...row, plainAfter: { ...plain, outs: plain.outs + 1 } })
  })

  it("another play", () => {
    const { row, plain, play } = walkedRow()
    const codes = { ...play.codes, [RunnerOrigin.enums.Batter]: "XH" }
    rejectsOracle({ ...row, plainAfter: { ...plain, play: { ...play, codes } } })
    rejectsOracle({ ...row, plainAfter: { ...plain, play: {
      ...play, thirdOut: "unexpected third out",
    } } })
  })
})
