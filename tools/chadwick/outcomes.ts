import { Array as Arr, Option, Record as Rec, Result,
  String as Str } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { RunMark } from "../../src/domain/plays.ts"
import { outsPerHalf } from "../../src/features/resolve.ts"
import { baseCodes, batterColumn, runnerColumns } from "./columns.ts"
import { errorCredits, outReadings, type OutReading, pickoffCaughtCode } from
  "./event-text.ts"
import type { Row } from "./input.ts"
import { Untranslated } from "./problem.ts"
import { counted, emptyTally, increment, tallyNames, tallySum, type Counted,
  type Tally } from "./tally.ts"

type OriginColumns = typeof batterColumn | typeof runnerColumns[number]
type Outcomes = Readonly<Record<string, object>>
type ReadOutcomes = Result.Result<Outcomes, Untranslated>
type ReadDestination = Result.Result<object, Untranslated>

const homeCodes = ["4", "5", "6"]
const batterBeforeRunners = Arr.prepend(runnerColumns, batterColumn)
const reached = DestinationKind.enums.Reached
const hitOutBases: Readonly<Record<string, PlateBase>> = {
  "20": PlateBase.enums.Second,
  "21": PlateBase.enums.Third,
  "22": PlateBase.enums.HomePlate,
}
const forceRemoved = "forceRemovedAtOutFalse"
const locationFallback = "readFallback:location"

/** Reads destinations for occupied origins, including stated run marks. */
export const outcomesFor = (
  row: Row, text: string, includeBatter: boolean,
): Counted<ReadOutcomes> => {
  const origins = includeBatter ? Arr.append(runnerColumns, batterColumn) :
    runnerColumns
  const invalid = Arr.findFirst(origins, (columns) =>
    !row[columns.player] && row[columns.destination] !== "0")
  if (Option.isSome(invalid)) return counted(Result.fail(new Untranslated({
    detail: `destinationOnEmptyBase:${invalid.value.destination}`,
  })))
  const occupied = Arr.filter(origins, (each) => Boolean(row[each.player]))
  const readings = outReadings(row, text)
  const left = forcedRunnersLeft(row, occupied)
  const remaining = Arr.filter(occupied, (each) =>
    !Arr.contains(left.value, each))
  const resolved = Arr.reduce(remaining, counted<ReadOutcomes>(
    Result.succeed(Rec.empty()), left.tally), readOrigin(row, text, readings))
  if (Result.isFailure(resolved.value)) return resolved
  const missing = missingLocations(occupied, readings)
  const ordered = inferOrder(row, occupied, resolved.value.success, readings)
  return counted(Result.succeed(ordered.value),
    tallySum.combineAll([resolved.tally, missing, ordered.tally]))
}

const readOrigin = (
  row: Row, text: string, readings: ReadonlyArray<OutReading>,
) => (previous: Counted<ReadOutcomes>, columns: OriginColumns):
  Counted<ReadOutcomes> => {
  if (Result.isFailure(previous.value)) return previous
  const outcome = destination(row, columns, text, readings)
  const outcomes = previous.value.success
  const updated = Result.map(outcome.value, (value) =>
    Rec.set(outcomes, columns.origin, value))
  return counted(updated, tallySum.combine(previous.tally, outcome.tally))
}

const destination = (
  row: Row, columns: OriginColumns, text: string,
  readings: ReadonlyArray<OutReading>,
): Counted<ReadDestination> => {
  const code = row[columns.destination] ?? Str.empty
  const credits = errorCredits(text, columns.origin)
  const matches = Arr.filter(readings, (each) => each.origin === columns.origin)
  if (code === "0") return readOut(row, columns, text, matches, credits)
  const tally = Arr.isReadonlyArrayNonEmpty(matches) ?
    increment(credits.tally, locationFallback) : credits.tally
  const base = Rec.get(baseCodes, code)
  if (Option.isSome(base)) {
    return counted(Result.succeed({ _tag: reached, base: base.value,
      credits: credits.value }), tally)
  }
  if (Arr.contains(homeCodes, code)) return counted(
    Result.succeed(homeDestination(code, credits.value)), tally)
  const refusal = new Untranslated({ detail: `destination:${code}` })
  return counted(Result.fail(refusal), tally)
}

const homeDestination = (code: string, credits: ReadonlyArray<object>) => {
  const runMark = code === "5" ? RunMark.enums.Unearned :
    code === "6" ? RunMark.enums.TeamUnearned : undefined
  const home = { _tag: DestinationKind.enums.Home, credits }
  return runMark === undefined ? home : { ...home, runMark }
}

const readOut = (
  row: Row, columns: OriginColumns, text: string,
  matches: ReadonlyArray<OutReading>, credits: Counted<ReadonlyArray<object>>,
): Counted<ReadDestination> => {
  const location = locatedOut(row, columns, text, matches)
  return counted(Result.succeed({ _tag: DestinationKind.enums.Out,
    credits: credits.value, at: location.value }),
  tallySum.combine(increment(credits.tally, forceRemoved), location.tally))
}

/** Use one unambiguous reading or retain T08a's location rule. */
const locatedOut = (
  row: Row, columns: OriginColumns, text: string,
  matches: ReadonlyArray<OutReading>,
): Counted<PlateBase> => {
  const reading = Option.getOrUndefined(Arr.head(matches))
  if (Arr.length(matches) === 1 && reading?.at !== undefined) {
    return counted(reading.at, tallyNames(reading.reading))
  }
  const fallback = outLocation(row, columns, text)
  return counted(fallback.value, tallyNames(locationFallback, fallback.reading))
}

const outLocation = (row: Row, columns: OriginColumns, text: string) => {
  if (columns.origin === RunnerOrigin.enums.Batter) {
    const hitBase = Rec.get(hitOutBases, row.EVENT_CD ?? Str.empty)
    const first = { value: PlateBase.enums.First, reading: "batterOutAtFirst" }
    return Option.match(hitBase, {
      onNone: () => first,
      onSome: (value) => ({ value, reading: "outAfterHit" }),
    })
  }
  if (row[columns.force] === "T") {
    return { value: columns.next, reading: "forceOutBase" }
  }
  const pickoff = row[columns.pickoff] === "T"
  if (row[columns.steal] === "T" || row[columns.caught] === "T" ||
      (pickoff && Str.startsWith(text, pickoffCaughtCode))) {
    return { value: columns.next, reading: "stealOutBase" }
  }
  if (pickoff) {
    return { value: columns.origin, reading: "pickoffOutBase" }
  }
  return { value: columns.next, reading: "runnerOutAtNextBase" }
}

const missingLocations = (
  occupied: ReadonlyArray<OriginColumns>, readings: ReadonlyArray<OutReading>,
): Tally => {
  const origins = Arr.dedupe(Arr.map(readings, (each) => each.origin))
  const missing = Arr.filter(origins, (origin) =>
    !Arr.some(occupied, (each) => each.origin === origin))
  return Arr.isReadonlyArrayEmpty(missing) ? emptyTally :
    { [locationFallback]: Arr.length(missing) }
}

interface ForcedRunners {
  readonly ends: Readonly<Record<string, string>>
  readonly left: ReadonlyArray<OriginColumns>
}

const writtenOuts = (row: Row, occupied: ReadonlyArray<OriginColumns>) =>
  Arr.filter(occupied, (each) => row[each.destination] === "0")

/** On the third out, each unwritten runner can force the one ahead onward. */
const forcedRunnersLeft = (
  row: Row, occupied: ReadonlyArray<OriginColumns>,
): Counted<ReadonlyArray<OriginColumns>> => {
  const outs = writtenOuts(row, occupied)
  if (Number(row.OUTS_CT) + Arr.length(outs) !== outsPerHalf) {
    return counted(Arr.empty())
  }
  const ends = Rec.fromEntries(Arr.map(occupied, (each) =>
    [each.destination, row[each.destination] ?? Str.empty] as const))
  const initial = { ends, left: Arr.empty<OriginColumns>() }
  const { left } = Arr.reduce(runnerColumns, initial, moveForcedRunner)
  return counted(left, Arr.isReadonlyArrayEmpty(left) ? emptyTally :
    { forcedRunnerLeft: Arr.length(left) })
}

const moveForcedRunner = (
  state: ForcedRunners, runner: OriginColumns, index: number,
): ForcedRunners => {
  const base = index + 1
  const code = String(base)
  const behind = Arr.take(batterBeforeRunners, base)
  if (state.ends[runner.destination] !== code ||
      !Arr.some(behind, (each) => state.ends[each.destination] === code)) {
    return state
  }
  const nextCode = String(base + 1)
  return { ends: Rec.set(state.ends, runner.destination, nextCode),
    left: Arr.append(state.left, runner) }
}

/** Read the complete out order or retain the entire origin order. */
const orderedOuts = (
  outs: ReadonlyArray<OriginColumns>, readings: ReadonlyArray<OutReading>,
): Counted<ReadonlyArray<OriginColumns>> => {
  const placed = Arr.flatMap(readings, (reading) =>
    Arr.filter(outs, (each) => each.origin === reading.origin))
  const length = Arr.length(outs)
  if (Arr.length(placed) === length && Arr.length(readings) === length &&
      Arr.length(Arr.dedupe(placed)) === length) {
    const unnamed = Arr.filter(readings, (reading) => reading.at === undefined)
    return counted(placed, tallyNames("read:outOrder",
      ...Arr.map(unnamed, (reading) => reading.reading)))
  }
  return counted(outs, tallyNames("readFallback:order", "order"))
}

/** Orders crossings and outs using Chadwick's run count (ruling 7). */
const inferOrder = (
  row: Row, origins: ReadonlyArray<OriginColumns>,
  outcomes: Outcomes, readings: ReadonlyArray<OutReading>,
): Counted<Outcomes> => {
  const outs = writtenOuts(row, origins)
  const crossingOrigins = Arr.filter(origins, (columns) =>
    Arr.contains(homeCodes, row[columns.destination] ?? Str.empty))
  if (Number(row.OUTS_CT) + Arr.length(outs) !== outsPerHalf ||
      Arr.isReadonlyArrayEmpty(crossingOrigins)) return counted(outcomes)
  const crossings = crossingOrder(crossingOrigins)
  const ordered = orderedOuts(outs, readings)
  const split = runSplit(Number(row.EVENT_RUNS_CT), Arr.length(crossings))
  const placed = [...Arr.take(crossings, split), ...ordered.value,
    ...Arr.drop(crossings, split)]
  return counted(Arr.reduce(placed, outcomes, placeOrder),
    tallySum.combine(tallyNames("crossingOrder"), ordered.tally))
}

const crossingOrder = (origins: ReadonlyArray<OriginColumns>) => {
  const batterOrigin = RunnerOrigin.enums.Batter
  const runners = Arr.filter(origins, (each) => each.origin !== batterOrigin)
  const batter = Arr.filter(origins, (each) => each.origin === batterOrigin)
  return Arr.appendAll(Arr.reverse(runners), batter)
}

/** Match the legacy slice offset even for negative or malformed run counts. */
const runSplit = (runs: number, length: number): number => {
  const offset = Math.trunc(runs)
  if (Number.isNaN(offset)) return 0
  return offset < 0 ? Math.max(0, length + offset) : Math.min(length, offset)
}

const placeOrder = (
  outcomes: Outcomes, { origin }: OriginColumns, index: number,
) => Rec.set(outcomes, origin, { ...outcomes[origin], order: index + 1 })
