import { PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, BattedBallType } from "../../src/domain/plays.ts"
import { baseCodes, batterCodes, batterColumn, battedBallCodes,
  positionCodes, runnerColumns } from "./columns.ts"
import type { Row } from "./input.ts"
import { count, type Counts } from "./problem.ts"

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
  BattedBallType.enums.Pop]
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
  `^${pickoffCaughtCode}([23H])|\\+${pickoffCaughtCode}([23H])` +
  `\\([1-9${errorCode}]+\\)`, "gu")

/** The advance clauses following the first period (Retrosheet event field). */
export const advances = (text: string): ReadonlyArray<string> =>
  (text.split(".")[1] ?? "").split(";")

/** Whether a permitted interference modifier is present. */
export const interference = (text: string): boolean =>
  interferencePattern.test(text.split(".")[0] ?? "")

/** Reads a POCS target at the start or alongside a batter play. */
export const pickoffCaught = (text: string, base: PlateBase): boolean =>
  pickoffTargets(text).some((target) => target === base)

/** Reads standalone error groups on the named runner's advance. */
export const errorCredits = (
  text: string, origin: RunnerOrigin, counts: Counts,
): ReadonlyArray<object> => {
  const credits = advances(text).filter((advance) =>
    origins[advance[0] ?? ""] === origin).flatMap((advance) =>
    Array.from(advance.matchAll(advanceErrorPattern))
      .flatMap((match) => {
        const position = positionCodes[match[1] ?? ""]
        if (position === undefined) return []
        count(counts, "read:advanceError")
        return [{ handlers: [{ position, madeError: true }],
          throwingError: match[2] !== undefined }]
      }))
  return credits
}

/** Reads potential outs in the order specified by T08a2 ruling 2. */
export const outReadings = (row: Row, text: string): Array<OutReading> => {
  const main = mainField(text).split(alongsideSeparator)[0] ?? ""
  const explicit = mainOuts(main)
  const advanceReadings = advances(text).flatMap(advanceOut)
  const type = battedBallCodes[row.BATTEDBALL_CD ?? ""]
  const result = batterCodes[row.EVENT_CD ?? ""]
  const batterFirst = main !== "" && row.BAT_DEST_ID === outDestination &&
    (catchTypes.some((each) => each === type) ||
      result === BatterResult.enums.Strikeout)
  const ordered = [...explicit, ...alongsideOuts(row, text),
    ...advanceReadings]
  return batterFirst ? batterFirstReadings(ordered) : ordered
}

const mainField = (text: string): string => text.split(/[/.]/u)[0] ?? ""

const pickoffTargets = (text: string): ReadonlyArray<PlateBase> =>
  Array.from(mainField(text).matchAll(pickoffTargetPattern))
    .flatMap((match) => {
      const target = targets[match[1] ?? match[2] ?? ""]
      return target === undefined ? [] : [target]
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
  return [...(batter.length === 0 ? [{
    origin: RunnerOrigin.enums.Batter, at: undefined,
    reading: "read:batterOutOrder",
  }] : batter), ...others]
}

/** Fielders followed by an origin, with an optional trailing batter out. */
const mainOuts = (main: string): Array<OutReading> => {
  if (!mainOutPattern.test(main)) return []
  const tagged = Array.from(main.matchAll(taggedOutPattern))
    .flatMap((match) => {
      const origin = origins[match[1] ?? ""]
      const found = columns.find((each) => each.origin === origin)
      return found === undefined ? [] : [{ origin: found.origin,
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
  const single = flagged[0]
  if (mainField(text).includes(alongsideSeparator) && pickoffs.length === 0 &&
      flagged.length === 1 && single !== undefined) {
    return [{ origin: single.origin, at: undefined,
      reading: "read:alongsideOutOrder" }]
  }
  return pickoffs
}

/** An error in the fielders' group denotes a safe attempt, not an out. */
const advanceOut = (advance: string): Array<OutReading> => {
  const match = advanceOutPattern.exec(advance)
  if (match === null || match[3]?.includes(errorCode)) return []
  const origin = origins[match[1] ?? ""]
  const at = targets[match[2] ?? ""]
  return origin === undefined || at === undefined ? [] :
    [{ origin, at, reading: "read:advanceOut" }]
}
