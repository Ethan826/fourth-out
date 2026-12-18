import { Result } from "effect"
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
  const adjusted = forcedAdvances(row, occupied, counts)
  const outcomes: Record<string, object> = {}
  for (const columns of occupied) {
    const outcome = destination(adjusted, columns, counts, text, readings)
    if (Result.isFailure(outcome)) return Result.fail(outcome.failure)
    outcomes[columns.origin] = outcome.success
  }
  for (const origin of new Set(readings.map((each) => each.origin))) {
    if (!occupied.some((each) => each.origin === origin)) {
      count(counts, "readFallback:location")
    }
  }
  inferOrder(adjusted, occupied, outcomes, counts, readings)
  return Result.succeed(outcomes)
}

/** State the omitted advance when a third-out destination collides. */
const forcedAdvances = (
  row: Row, occupied: ReadonlyArray<OriginColumns>, counts: Counts,
): Row => {
  const outs = occupied.filter((each) => row[each.destination] === "0")
  if (Number(row.OUTS_CT) + outs.length !== outsPerHalf) return row
  const adjusted = { ...row }
  const ordered = [batterColumn, ...runnerColumns]
  for (const [index, runner] of runnerColumns.entries()) {
    const code = String(index + 1)
    const behind = ordered.slice(0, index + 1)
    if (occupied.includes(runner) &&
        adjusted[runner.destination] === code &&
        behind.some((each) => occupied.includes(each) &&
          adjusted[each.destination] === code)) {
      adjusted[runner.destination] = String(Number(code) + 1)
      count(counts, "forcedAdvanceOnThirdOut")
    }
  }
  return adjusted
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
