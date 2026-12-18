import { Result } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { RunMark } from "../../src/domain/plays.ts"
import { baseCodes, batterColumn, runnerColumns } from "./columns.ts"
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
      (row[columns.pickoff] === "T" && text.startsWith("POCS"))) {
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
): Result.Result<object, Untranslated> => {
  const code = row[columns.destination] ?? ""
  const base = baseCodes[code]
  if (base !== undefined) {
    return Result.succeed({ _tag: DestinationKind.enums.Reached,
      base, credits: [] })
  }
  if (homeCodes.includes(code)) {
    const runMark = code === "5" ? RunMark.enums.Unearned :
      code === "6" ? RunMark.enums.TeamUnearned : undefined
    return Result.succeed({ _tag: DestinationKind.enums.Home, credits: [],
      ...(runMark === undefined ? {} : { runMark }) })
  }
  if (code === "0") {
    count(counts, "forceRemovedAtOutFalse")
    return Result.succeed({
      _tag: DestinationKind.enums.Out, credits: [],
      at: outLocation(row, columns, counts, text),
    })
  }
  return Result.fail(new Untranslated({ detail: "destination:" + code }))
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
  const outcomes: Record<string, object> = {}
  for (const columns of occupied) {
    const outcome = destination(row, columns, counts, text)
    if (Result.isFailure(outcome)) return Result.fail(outcome.failure)
    outcomes[columns.origin] = outcome.success
  }
  inferOrder(row, occupied, outcomes, counts)
  return Result.succeed(outcomes)
}

/** Orders crossings and outs using Chadwick's run count (ruling 7). */
const inferOrder = (
  row: Row, origins: ReadonlyArray<OriginColumns>,
  outcomes: Record<string, object>, counts: Counts,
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
  if (Number(row.OUTS_CT) + outs.length !== 3 || crossings.length === 0) {
    return
  }
  count(counts, "order")
  const runs = Number(row.EVENT_RUNS_CT)
  const ordered = [...crossings.slice(0, runs), ...outs,
    ...crossings.slice(runs)]
  ordered.forEach((columns, index) => {
    outcomes[columns.origin] = { ...outcomes[columns.origin], order: index + 1 }
  })
}
