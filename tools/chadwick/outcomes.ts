import { Array as Arr, Result, String as Str } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { RunMark } from "../../src/domain/plays.ts"
import { outsPerHalf } from "../../src/features/resolve.ts"
import { baseCodes, batterColumn, runnerColumns } from "./columns.ts"
import { errorCredits, outReadings, type OutReading, pickoffCaughtCode } from
  "./event-text.ts"
import type { Row } from "./input.ts"
import { count, type Counts, Untranslated } from "./problem.ts"

type OriginColumns = typeof batterColumn | typeof runnerColumns[number]

const homeCodes = ["4", "5", "6"]
const hitOutBases: Readonly<Record<string, PlateBase>> = {
  "20": PlateBase.enums.Second,
  "21": PlateBase.enums.Third,
  "22": PlateBase.enums.HomePlate,
}

/** The inferred out location, under the readings of ruling 7. */
export const outLocation = (
  row: Row, columns: OriginColumns, counts: Counts, text: string,
): PlateBase => {
  if (columns.origin === RunnerOrigin.enums.Batter) {
    const hitBase = hitOutBases[row.EVENT_CD ?? ""]
    count(counts, hitBase === undefined ? "batterOutAtFirst" : "outAfterHit")
    return hitBase ?? PlateBase.enums.First
  }
  if (row[columns.force] === "T") {
    count(counts, "forceOutBase")
    return columns.next
  }
  if (row[columns.steal] === "T" || row[columns.caught] === "T" ||
      (row[columns.pickoff] === "T" && text.startsWith(pickoffCaughtCode))) {
    count(counts, "stealOutBase")
    return columns.next
  }
  if (row[columns.pickoff] === "T") {
    count(counts, "pickoffOutBase")
    return columns.origin
  }
  count(counts, "runnerOutAtNextBase")
  return columns.next
}

const destination = (
  row: Row, columns: OriginColumns, counts: Counts, text: string,
  readings: ReadonlyArray<OutReading>,
): Result.Result<object, Untranslated> => {
  const code = row[columns.destination] ?? ""
  const credits = errorCredits(text, columns.origin, counts)
  const matches = readings.filter((each) => each.origin === columns.origin)
  if (code !== "0" && matches.length > 0) {
    count(counts, "readFallback:location")
  }
  const base = baseCodes[code]
  if (base !== undefined) {
    return Result.succeed({ _tag: DestinationKind.enums.Reached,
      base, credits })
  }
  if (homeCodes.includes(code)) {
    const runMark = code === "5" ? RunMark.enums.Unearned :
      code === "6" ? RunMark.enums.TeamUnearned : undefined
    return Result.succeed({ _tag: DestinationKind.enums.Home, credits,
      ...(runMark === undefined ? {} : { runMark }) })
  }
  if (code === "0") {
    count(counts, "forceRemovedAtOutFalse")
    return Result.succeed({
      _tag: DestinationKind.enums.Out, credits,
      at: locatedOut(row, columns, counts, text, matches),
    })
  }
  return Result.fail(new Untranslated({ detail: "destination:" + code }))
}

/** Use one unambiguous reading; otherwise retain T08a's location rule. */
const locatedOut = (
  row: Row, columns: OriginColumns, counts: Counts, text: string,
  matches: ReadonlyArray<OutReading>,
): PlateBase => {
  const reading = matches[0]
  if (matches.length === 1 && reading?.at !== undefined) {
    count(counts, reading.reading)
    return reading.at
  }
  count(counts, "readFallback:location")
  return outLocation(row, columns, counts, text)
}

/** Reads destinations for occupied origins, including stated run marks. */
export const outcomesFor = (
  row: Row, text: string, includeBatter: boolean, counts: Counts,
): Result.Result<Record<string, object>, Untranslated> => {
  const origins = includeBatter ?
    [...runnerColumns, batterColumn] : runnerColumns
  const invalid = origins.find((columns) =>
    !row[columns.player] && row[columns.destination] !== "0")
  if (invalid !== undefined) return Result.fail(new Untranslated({
    detail: "destinationOnEmptyBase:" + invalid.destination,
  }))
  const occupied = origins.filter((columns) => Boolean(row[columns.player]))
  const readings = outReadings(row, text)
  const left = forcedRunnersLeft(row, occupied, counts)
  const outcomes: Record<string, object> = {}
  for (const columns of occupied.filter((each) => !left.includes(each))) {
    const outcome = destination(row, columns, counts, text, readings)
    if (Result.isFailure(outcome)) return Result.fail(outcome.failure)
    outcomes[columns.origin] = outcome.success
  }
  for (const origin of new Set(readings.map((each) => each.origin))) {
    if (!occupied.some((each) => each.origin === origin)) {
      count(counts, "readFallback:location")
    }
  }
  inferOrder(row, occupied, outcomes, counts, readings)
  return Result.succeed(outcomes)
}

/**
 * The runners a third-out play leaves on their bases unwritten, each
 * counted as `forcedRunnerLeft`. Chadwick keeps such a runner on his base
 * beside the runner forced onto it; the step accepts him there only with
 * his outcome unstated (design section 7.7 as amended on 2026-12-19, T08a5
 * ruling 3). A runner is left when a runner behind him ends on his base,
 * or would have, had the runner on that base been moved on: so with the
 * bases loaded and nothing written, the runners from first and second are
 * both left.
 */
const forcedRunnersLeft = (
  row: Row, occupied: ReadonlyArray<OriginColumns>, counts: Counts,
): ReadonlyArray<OriginColumns> => {
  const outs = occupied.filter((each) => row[each.destination] === "0")
  if (Number(row.OUTS_CT) + outs.length !== outsPerHalf) return Arr.empty()
  const ends = new Map(occupied.map((each) =>
    [each, row[each.destination] ?? Str.empty] as const))
  const ordered = [batterColumn, ...runnerColumns]
  const left = Arr.empty<OriginColumns>()
  for (const [index, runner] of runnerColumns.entries()) {
    const code = String(index + 1)
    const behind = ordered.slice(0, index + 1)
    if (ends.get(runner) === code &&
        behind.some((each) => ends.get(each) === code)) {
      ends.set(runner, String(Number(code) + 1))
      left.push(runner)
      count(counts, "forcedRunnerLeft")
    }
  }
  return left
}

/** Read the complete out order or retain the entire origin order. */
const orderedOuts = (
  outs: ReadonlyArray<OriginColumns>, readings: ReadonlyArray<OutReading>,
  counts: Counts,
): ReadonlyArray<OriginColumns> => {
  const placed = readings.flatMap((reading) =>
    outs.filter((each) => each.origin === reading.origin))
  if (placed.length === outs.length && readings.length === outs.length &&
      new Set(placed).size === outs.length) {
    count(counts, "read:outOrder")
    for (const reading of readings) {
      if (reading.at === undefined) count(counts, reading.reading)
    }
    return placed
  }
  count(counts, "readFallback:order")
  count(counts, "order")
  return outs
}

/** Orders crossings and outs using Chadwick's run count (ruling 7). */
const inferOrder = (
  row: Row, origins: ReadonlyArray<OriginColumns>,
  outcomes: Record<string, object>, counts: Counts,
  readings: ReadonlyArray<OutReading>,
): void => {
  const outs = origins.filter((columns) => row[columns.destination] === "0")
  const crossingOrigins = origins.filter((columns) =>
    homeCodes.includes(row[columns.destination] ?? ""))
  const crossings = [
    ...crossingOrigins.filter((columns) =>
      columns.origin !== RunnerOrigin.enums.Batter).reverse(),
    ...crossingOrigins.filter((columns) =>
      columns.origin === RunnerOrigin.enums.Batter),
  ]
  if (Number(row.OUTS_CT) + outs.length !== outsPerHalf ||
      crossings.length === 0) {
    return
  }
  count(counts, "crossingOrder")
  const runs = Number(row.EVENT_RUNS_CT)
  const ordered = [...crossings.slice(0, runs),
    ...orderedOuts(outs, readings, counts),
    ...crossings.slice(runs)]
  ordered.forEach((columns, index) => {
    outcomes[columns.origin] = { ...outcomes[columns.origin], order: index + 1 }
  })
}
