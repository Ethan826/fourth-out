import { Array as Arr, Data, Result, String } from "effect"
import { RunnerOrigin } from "../../src/domain/bases.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import type { CreditGroup } from "../../src/domain/outcomes.ts"
import { baseCodes, positionCodes } from "./columns.ts"
import { advances } from "./event-text.ts"

/** A named credit form that the reader cannot represent in full. */
export class CreditsUnread extends Data.TaggedError("CreditsUnread")<{
  /** The unsupported form or placement. */
  readonly detail: string
}> {}

/** A group attached to an origin by the main field or an advance. */
export interface OriginCredit {
  /** Runner identified by the event text. */
  readonly origin: RunnerOrigin
  /** Ordered handlers and error mark. */
  readonly group: typeof CreditGroup.Type
  /** Whether the text attaches this group to an advance. */
  readonly advance: boolean
}

/** A runner-part credit as written in the main field. */
export interface PartCredit {
  /** Retrosheet part token including its target. */
  readonly token: string
  /** Ordered handlers and error mark. */
  readonly group: typeof CreditGroup.Type
}

/** Credits read from the complete event field. */
export interface CreditText {
  /** Fielders named by the batter token, in order. */
  readonly fielders: ReadonlyArray<FieldingPosition>
  /** Groups attached to a named runner or batter. */
  readonly groups: ReadonlyArray<OriginCredit>
  /** Groups attached to runner-play tokens. */
  readonly parts: ReadonlyArray<PartCredit>
}

const batterCode = "B"
const origins: Readonly<Record<string, RunnerOrigin>> = {
  ...baseCodes, [batterCode]: RunnerOrigin.enums.Batter,
}
const markers = /[!+-]/gu
const mainOut = /^(?:[1-9]+\([B123]\))*[1-9]*$/u
const mainError = /^[1-9]+E[1-9]$/u
const outRun = /([1-9]+)(?:\(([B123])\)|$)/gu
const batterToken = /^(?:K|S|D|T|HR|E|FC|FLE|C\/E|DGR)([1-9]*)$/u
const partToken = /^(CS|POCS|PO)([123H])\(([^()]*)\)$/u
const noCredit = /^(?:W|IW|HP|C|BK|DI|OA|WP|PB|SB[23H](?:\((?:UR|TUR)\))?)$/u
const groupPattern = /^([1-9]*)(?:E([1-9]))?(\/TH)?$/u
const nonCreditGroup = /^(?:UR|TUR|NR|RBI|WP|PB|TH|SB[23H])$/u
const throwToken = /(?<=[/(])TH[^/().;]*/gu
const validThrowToken = /^TH[123H]?$/u
const runnerToken = /^(?:BK|DI|OA|WP|PB|SB[23H](?:\((?:UR|TUR)\))?)$/u
const alongsidePrefix = /^(?:K[1-9]*|W|IW)$/u

/** Reads supported credits or names the form requiring the old translation. */
export const readCredits = (
  text: string,
): Result.Result<CreditText, CreditsUnread> =>
  Result.flatMap(dropThrowTargets(text), readPlainCredits)

/** T08a4 drops a whole target token and refuses a malformed one by name. */
const dropThrowTargets = (text: string): Result.Result<string, CreditsUnread> => {
  const tokens = Array.from(String.matchAll(text, throwToken))
  if (Arr.some(tokens, (token) => !validThrowToken.test(token[0]))) {
    return unread("throwTargetForm")
  }
  return Result.succeed(String.replace(text, throwToken, "TH"))
}

const readPlainCredits = (
  text: string,
): Result.Result<CreditText, CreditsUnread> => {
  const main = text.split(".")[0] ?? String.empty
  const normalized = main.replace(/^C\/E/u, "C~E")
  const [tokens = String.empty, ...modifiers] =
    normalized.split(/\/(?![^()]*\))/u)
  if (modifiers.some((modifier) => /^E[1-9]/u.test(modifier))) {
    return unread("modifierError")
  }
  if (mainError.test(tokens.replace(markers, String.empty)) &&
    modifiers.includes("TH")) return unread("main:$E$/TH")
  const read = readMain(tokens.replace("C~E", "C/E"), modifiers.includes("TH"))
  if (Result.isFailure(read)) return read
  const extra = readAdvances(text)
  return Result.map(extra, (groups) => ({
    ...read.success, groups: [...read.success.groups, ...groups],
  }))
}

const unread = (detail: string) =>
  Result.fail(new CreditsUnread({ detail }))

/** The grammar's dollar sign stands for a run of fielder digits. */
const form = (token: string) => token.replace(/[1-9]+/gu, "$")

const positions = (digits: string): Array<FieldingPosition> =>
  Array.from(digits).flatMap((digit) => {
    const position = positionCodes[digit]
    return position === undefined ? Arr.empty() : [position]
  })

/** A credit group preserves repeated handlers and flags its final error. */
const readGroup = (text: string) => {
  const match = groupPattern.exec(text.replace(markers, String.empty))
  if (match === null) return unread(String.ReducerConcat.combineAll([
    "groupForm:", form(text),
  ]))
  const handlers = positions(match[1] ?? String.empty).map((position) =>
    ({ position, madeError: false }))
  const error = positionCodes[match[2] ?? String.empty]
  const all = error === undefined ? handlers :
    [...handlers, { position: error, madeError: true }]
  if (!Arr.isArrayNonEmpty(all)) return unread("emptyGroup")
  const group: typeof CreditGroup.Type = {
    handlers: all, throwingError: error !== undefined && match[3] !== undefined,
  }
  return Result.succeed(group)
}

const readMain = (text: string, throwing: boolean):
  Result.Result<CreditText, CreditsUnread> => {
  const strikeoutError = /^(K[1-9!+-]*)\+(E[1-9])$/u.exec(text)
  if (strikeoutError !== null) {
    return readStrikeoutError(strikeoutError, throwing)
  }
  const tokens = text.split(/;|\+(?=[A-Z])/u)
  if (!validCombination(tokens)) return unread(String.ReducerConcat.combineAll([
    "combinedMain:", form(text),
  ]))
  let reading = emptyReading()
  for (const token of tokens) {
    const next = mainToken(token.replace(markers, String.empty))
    if (Result.isFailure(next)) return next
    reading = {
      fielders: [...reading.fielders, ...next.success.fielders],
      groups: [...reading.groups, ...next.success.groups],
      parts: [...reading.parts, ...next.success.parts],
    }
  }
  return Result.succeed(reading)
}

/** The error following K cancels the batter's out, as an outcome credit. */
const readStrikeoutError = (match: RegExpExecArray, throwing: boolean) =>
  Result.map(readGroup(match[2] ?? String.empty), (group): CreditText => ({
    ...emptyReading(), fielders: positions((match[1] ?? String.empty)
      .replace(/[^1-9]/gu, String.empty)),
    groups: [{ origin: RunnerOrigin.enums.Batter,
      advance: true, group: { ...group, throwingError: throwing } }],
  }))

/** Alongside tokens follow a terminal pitch result or another runner part. */
const validCombination = (tokens: ReadonlyArray<string>): boolean => {
  if (tokens.length === 1) return true
  const [first = String.empty, ...rest] = tokens.map((token) =>
    token.replace(markers, String.empty))
  const runner = (token: string) =>
    runnerToken.test(token) || partToken.test(token)
  return (alongsidePrefix.test(first) || runner(first)) && rest.every(runner)
}

const emptyReading = (): CreditText => ({
  fielders: Arr.empty(), groups: Arr.empty(), parts: Arr.empty(),
})

const mainToken = (token: string): Result.Result<CreditText, CreditsUnread> => {
  if (mainError.test(token)) return Result.map(readGroup(token), (group) => ({
    ...emptyReading(), groups: [{ origin: RunnerOrigin.enums.Batter,
      group, advance: false }],
  }))
  if (token !== String.empty && mainOut.test(token)) return readOuts(token)
  const batter = batterToken.exec(token)
  if (batter !== null) return Result.succeed({
    ...emptyReading(), fielders: positions(batter[1] ?? String.empty),
  })
  const part = partToken.exec(token)
  if (part !== null) return Result.map(readGroup(part[3] ?? String.empty),
    (group) => ({ ...emptyReading(), parts: [{
      token: String.ReducerConcat.combineAll([part[1] ?? String.empty,
        part[2] ?? String.empty]), group,
    }] }))
  if (noCredit.test(token)) return Result.succeed(emptyReading())
  return unread(String.ReducerConcat.combineAll(["main:", form(token)]))
}

/** The previous putout starts the next run unless it is already present. */
const readOuts = (token: string): Result.Result<CreditText, CreditsUnread> => {
  const groups = Arr.empty<OriginCredit>()
  let previous: string = String.empty
  for (const match of token.matchAll(outRun)) {
    const run = match[1] ?? String.empty
    const chained = run.startsWith(previous) ? run :
      String.ReducerConcat.combineAll([previous, run])
    const group = readGroup(chained)
    if (Result.isFailure(group)) return Result.fail(group.failure)
    const origin = origins[match[2] ?? batterCode]
    if (origin === undefined) return unread("outOrigin")
    groups.push({ origin, group: group.success, advance: false })
    previous = run.slice(-1)
  }
  return Result.succeed({ ...emptyReading(), groups })
}

const readAdvances = (text: string): Result.Result<
  Array<OriginCredit>, CreditsUnread
> => {
  const groups = Arr.empty<OriginCredit>()
  for (const advance of advances(text)) {
    if (advance === String.empty) continue
    const match = /^([B123])[-X][123H]((?:\([^()]*\))*)$/u.exec(advance)
    if (match === null) return unread(String.ReducerConcat.combineAll([
      "advanceForm:", form(advance),
    ]))
    const origin = origins[match[1] ?? String.empty]
    if (origin === undefined) return unread("advanceOrigin")
    for (const item of (match[2] ?? String.empty).matchAll(/\(([^()]*)\)/gu)) {
      const token = item[1] ?? String.empty
      if (nonCreditGroup.test(token)) continue
      const group = readGroup(token)
      if (Result.isFailure(group)) return Result.fail(group.failure)
      groups.push({ origin, group: group.success, advance: true })
    }
  }
  return Result.succeed(groups)
}
