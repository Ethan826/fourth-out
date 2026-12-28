import { Array as Arr, Option, String as Str } from "effect"
import { PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, BattedBallType } from "../../src/domain/plays.ts"
import { battedBallType } from "./batted-ball.ts"
import { baseCodes, batterCodes, batterColumn,
  positionCodes, runnerColumns } from "./columns.ts"
import type { Row } from "./input.ts"
import { counted, emptyTally, type Counted } from "./tally.ts"

/** One possible out read from the event field, in text order. */
export interface OutReading {
  /** Starting origin named by the text. */
  origin: RunnerOrigin
  /** Base from the text, or undefined for an order-only reading. */
  at: PlateBase | undefined
  /** Name of the location or order reading to count when accepted. */
  reading: string
}

const origins: Readonly<Record<string, RunnerOrigin>> = {
  ...baseCodes, B: RunnerOrigin.enums.Batter,
}
const targets: Readonly<Record<string, PlateBase>> = {
  ...baseCodes, H: PlateBase.enums.HomePlate,
}
const columns = [batterColumn, ...runnerColumns]
const catchTypes = [BattedBallType.enums.Fly, BattedBallType.enums.Line,
  BattedBallType.enums.Pop, BattedBallType.enums.PopBunt,
  BattedBallType.enums.LineBunt]
const outDestination = "0"
const flagSet = "T"
const alongsideSeparator = "+"
const errorCode = "E"
const interferencePattern = /\/(?:FINT|INT)(?:\/|\.|$)/u
const advanceErrorPattern = new RegExp(
  `\\(${errorCode}([1-9])(/TH[123H]?)?\\)`, "gu")
const mainOutPattern = /^(?:[1-9]+\([B123]\))*[1-9]*$/u
const taggedOutPattern = /[1-9]+\(([B123])\)/gu
const trailingBatterOutPattern = /[1-9]$/u
const advanceOutPattern = /^([B123])X([123H])(?:\(([^)]*)\))?/u

/** Retrosheet's pickoff caught-stealing token. */
export const pickoffCaughtCode = "POCS"
const pickoffTargetPattern = new RegExp(
  Str.ReducerConcat.combineAll([
    `^${pickoffCaughtCode}([23H])|\\+${pickoffCaughtCode}([23H])`,
    `\\([1-9${errorCode}]+\\)`,
  ]), "gu")

/** The advance clauses following the first period (Retrosheet event field). */
export const advances = (text: string): ReadonlyArray<string> =>
  (text.split(".")[1] ?? Str.empty).split(";")

/** A WP or PB token must occur in its own parenthesized advance group. */
export const hasAdvanceCode = (advance: string, code: string): boolean =>
  advance.includes(`(${code})`)

/** Whether a permitted interference modifier is present. */
export const interference = (text: string): boolean =>
  interferencePattern.test(firstPart(text.split(".")))

/** Reads a POCS target at the start or alongside a batter play. */
export const pickoffCaught = (text: string, base: PlateBase): boolean =>
  pickoffTargets(text).some((target) => target === base)

/** Reads standalone error groups on the named runner's advance. */
export const errorCredits = (
  text: string, origin: RunnerOrigin,
): Counted<ReadonlyArray<object>> => {
  const credits = advances(text).filter((advance) =>
    origins[advance.charAt(0)] === origin).flatMap((advance) =>
    Array.from(advance.matchAll(advanceErrorPattern))
      .flatMap((match) => {
        const position = positionCodes[match[1] ?? Str.empty]
        if (position === undefined) return Arr.empty()
        return [{ handlers: [{ position, madeError: true }],
          throwingError: match[2] !== undefined }]
      }))
  return counted(credits, Arr.isReadonlyArrayEmpty(credits) ? emptyTally :
    { "read:advanceError": Arr.length(credits) })
}

/** Reads potential outs in the order specified by T08a2 ruling 2. */
export const outReadings = (row: Row, text: string): Array<OutReading> => {
  const main = firstPart(mainField(text).split(alongsideSeparator))
  const explicit = mainOuts(main)
  const advanceReadings = advances(text).flatMap(advanceOut)
  const type = battedBallType(row)
  const result = batterCodes[row.EVENT_CD ?? Str.empty]
  const batterFirst = Str.isNonEmpty(main) &&
    row.BAT_DEST_ID === outDestination &&
    (catchTypes.some((each) => each === type) ||
      result === BatterResult.enums.Strikeout)
  const ordered = [...explicit, ...alongsideOuts(row, text),
    ...advanceReadings]
  return batterFirst ? batterFirstReadings(ordered) : ordered
}

const firstPart = (parts: ReadonlyArray<string>): string =>
  Option.getOrElse(Arr.head(parts), () => Str.empty)

const mainField = (text: string): string => firstPart(text.split(/[/.]/u))

const pickoffTargets = (text: string): ReadonlyArray<PlateBase> =>
  Array.from(mainField(text).matchAll(pickoffTargetPattern))
    .flatMap((match) => {
      const target = targets[match[1] ?? match[2] ?? Str.empty]
      return target === undefined ? Arr.empty() : [target]
    })

const batterOut = (reading: string): OutReading => ({
  origin: RunnerOrigin.enums.Batter, at: PlateBase.enums.First, reading,
})

/** A catch or strikeout precedes other outs; retain any stated base. */
const batterFirstReadings = (
  readings: ReadonlyArray<OutReading>,
): Array<OutReading> => {
  const batter = readings.filter((each) =>
    each.origin === RunnerOrigin.enums.Batter)
  const others = readings.filter((each) =>
    each.origin !== RunnerOrigin.enums.Batter)
  return [...(Arr.isReadonlyArrayEmpty(batter) ? [{
    origin: RunnerOrigin.enums.Batter, at: undefined,
    reading: "read:batterOutOrder",
  }] : batter), ...others]
}

/** Fielders followed by an origin, with an optional trailing batter out. */
const mainOuts = (main: string): Array<OutReading> => {
  if (!mainOutPattern.test(main)) return Arr.empty()
  const tagged = Array.from(main.matchAll(taggedOutPattern))
    .flatMap((match) => {
      const origin = origins[match[1] ?? Str.empty]
      const found = columns.find((each) => each.origin === origin)
      return found === undefined ? Arr.empty() : [{ origin: found.origin,
        at: found.next, reading: "read:mainOut" }]
    })
  return trailingBatterOutPattern.test(main) ?
    [...tagged, batterOut("read:mainOut")] : tagged
}

/** POCS names a target; a single flagged alongside out has a known order. */
const alongsideOuts = (row: Row, text: string): Array<OutReading> => {
  const pickoffs = pickoffTargets(text).flatMap((target) =>
    runnerColumns.filter((each) => each.next === target).map((each) =>
      ({ origin: each.origin, at: target, reading: "read:POCSOut" })))
  const flagged = runnerColumns.filter((each) =>
    (row[each.caught] === flagSet || row[each.pickoff] === flagSet ||
      row[each.steal] === flagSet) &&
    row[each.destination] === outDestination &&
    !pickoffs.some((out) => out.origin === each.origin))
  const single = Arr.head(flagged)
  if (mainField(text).includes(alongsideSeparator) &&
      Arr.isReadonlyArrayEmpty(pickoffs) &&
      Arr.length(flagged) === 1 && Option.isSome(single)) {
    return [{ origin: single.value.origin, at: undefined,
      reading: "read:alongsideOutOrder" }]
  }
  return pickoffs
}

/** An error in the fielders' group denotes a safe attempt, not an out. */
const advanceOut = (advance: string): Array<OutReading> => {
  const match = advanceOutPattern.exec(advance)
  if (match === null || match[3]?.includes(errorCode)) return Arr.empty()
  const origin = origins[match[1] ?? Str.empty]
  const at = targets[match[2] ?? Str.empty]
  return origin === undefined || at === undefined ? Arr.empty() :
    [{ origin, at, reading: "read:advanceOut" }]
}
