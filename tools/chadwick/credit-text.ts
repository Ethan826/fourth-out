import { Array as Arr, Data, Iterable, Option, Record as Rec, Result,
  Predicate, String } from "effect"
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
const throwModifier = "TH"
const modifierError = /^E[1-9]/u
const strikeoutError = /^(K[1-9!+-]*)\+(E[1-9])$/u
const advancePattern = /^([B123])[-X][123H]((?:\([^()]*\))*)$/u
const advanceGroup = /\(([^()]*)\)/gu
/** Reads supported credits or names the form requiring the old translation. */
export const readCredits = (
  text: string,
): Result.Result<CreditText, CreditsUnread> =>
  Result.flatMap(dropThrowTargets(text), readPlainCredits)

/** Drop a whole throw target token or name the malformed form. */
const dropThrowTargets = (text: string) => {
  const valid = (token: string) => validThrowToken.test(token)
  const invalid = (token: RegExpMatchArray) =>
    !Option.exists(Arr.head(token), valid)
  const malformed = Iterable.some(String.matchAll(text, throwToken), invalid)
  if (malformed) return unread("throwTargetForm")
  return Result.succeed(String.replace(text, throwToken, throwModifier))
}
const readPlainCredits = (text: string) => {
  const [main] = String.split(text, ".")
  const normalized = String.replace(main, /^C\/E/u, "C~E")
  const [tokens, ...modifiers] = String.split(normalized, /\/(?![^()]*\))/u)
  const hasError = (modifier: string) => modifierError.test(modifier)
  if (Arr.some(modifiers, hasError)) return unread("modifierError")
  const throwing = Arr.contains(modifiers, throwModifier)
  if (mainError.test(unmarked(tokens)) && throwing) return unread("main:$E$/TH")
  const read = readMain(String.replace(tokens, "C~E", "C/E"), throwing)
  if (Result.isFailure(read)) return read
  const addAdvances = (groups: ReadonlyArray<OriginCredit>) => ({
    ...read.success, groups: Arr.appendAll(read.success.groups, groups),
  })
  return Result.map(readAdvances(text), addAdvances)
}

const unread = (detail: string) =>
  Result.fail(new CreditsUnread({ detail }))
const unreadForm = (kind: string, token: string) =>
  unread(`${kind}:${form(token)}`)

/** The grammar's dollar sign stands for a run of fielder digits. */
const form = (token: string) => String.replace(token, /[1-9]+/gu, "$")
const unmarked = (text: string) => String.replace(text, markers, String.empty)
const positions = (digits: string): Array<FieldingPosition> =>
  Arr.getSomes(Arr.map(Arr.fromIterable(digits), positionOf))
const positionOf = (digit: string) => Rec.get(positionCodes, digit)

/** A credit group preserves repeated handlers and flags its final error. */
const readGroup = (text: string) => {
  const match = groupPattern.exec(unmarked(text))
  if (Predicate.isNull(match)) return unreadForm("groupForm", text)
  const [, digits = String.empty, errorCode = String.empty, throwMark] = match
  const handlers = Arr.map(positions(digits), handler)
  const error = Option.map(positionOf(errorCode), errorHandler)
  const all = Arr.appendAll(handlers, Option.toArray(error))
  if (!Arr.isArrayNonEmpty(all)) return unread("emptyGroup")
  const group: typeof CreditGroup.Type = {
    handlers: all, throwingError: Option.isSome(error) &&
      !Predicate.isUndefined(throwMark),
  }
  return Result.succeed(group)
}
const handler = (position: FieldingPosition) => ({ position, madeError: false })
const errorHandler = (position: FieldingPosition) =>
  ({ position, madeError: true })

const readMain = (text: string, throwing: boolean):
  Result.Result<CreditText, CreditsUnread> => {
  const strikeout = strikeoutError.exec(text)
  if (Predicate.isNotNull(strikeout)) {
    return readStrikeoutError(strikeout, throwing)
  }
  const tokens = String.split(text, /;|\+(?=[A-Z])/u)
  if (!validCombination(tokens)) return unreadForm("combinedMain", text)
  const readToken = (token: string) => mainToken(unmarked(token))
  return Result.map(Result.all(Iterable.map(tokens, readToken)), mergeReadings)
}
const mergeReadings = (readings: ReadonlyArray<CreditText>): CreditText => ({
  fielders: Arr.flatMap(readings, fieldersOf),
  groups: Arr.flatMap(readings, groupsOf),
  parts: Arr.flatMap(readings, partsOf),
})
const fieldersOf = ({ fielders }: CreditText) => fielders
const groupsOf = ({ groups }: CreditText) => groups
const partsOf = ({ parts }: CreditText) => parts

/** The error following K cancels the batter's out, as an outcome credit. */
const readStrikeoutError = (
  [, token = String.empty, error = String.empty]: RegExpExecArray,
  throwing: boolean,
) => {
  const fielders = positions(String.replace(token, /[^1-9]/gu, String.empty))
  const reading = (group: typeof CreditGroup.Type): CreditText => ({
    ...emptyReading, fielders,
    groups: [{ origin: RunnerOrigin.enums.Batter,
      advance: true, group: { ...group, throwingError: throwing } }],
  })
  return Result.map(readGroup(error), reading)
}

/** Alongside tokens follow a terminal pitch result or another runner part. */
const validCombination = (tokens: ReadonlyArray<string>): boolean => {
  if (Arr.length(tokens) === 1) return true
  const [first = String.empty, ...rest] = Arr.map(tokens, unmarked)
  const runner = (token: string) =>
    runnerToken.test(token) || partToken.test(token)
  return (alongsidePrefix.test(first) || runner(first)) &&
    Arr.every(rest, runner)
}

const emptyReading: CreditText = {
  fielders: Arr.empty(), groups: Arr.empty(), parts: Arr.empty(),
}
const mainToken = (token: string): Result.Result<CreditText, CreditsUnread> => {
  if (mainError.test(token)) return Result.map(readGroup(token), (group) => ({
    ...emptyReading, groups: [{ origin: RunnerOrigin.enums.Batter,
      group, advance: false }],
  }))
  if (String.isNonEmpty(token) && mainOut.test(token)) return readOuts(token)
  const batter = batterToken.exec(token)
  if (Predicate.isNotNull(batter)) return Result.succeed({
    ...emptyReading, fielders: positions(batter[1] ?? String.empty),
  })
  const part = partToken.exec(token)
  if (Predicate.isNotNull(part)) return readPart(part)
  if (noCredit.test(token)) return Result.succeed(emptyReading)
  return unreadForm("main", token)
}
const readPart = (match: RegExpExecArray) => {
  const [, name, target, credit] = match
  const token = String.ReducerConcat.combineAll([
    name ?? String.empty, target ?? String.empty])
  const reading = (group: typeof CreditGroup.Type): CreditText =>
    ({ ...emptyReading, parts: [{ token, group }] })
  return Result.map(readGroup(credit ?? String.empty), reading)
}

/** The previous putout starts the next run unless it is already present. */
const readOuts = (token: string): Result.Result<CreditText, CreditsUnread> => {
  const matches = Arr.fromIterable(String.matchAll(token, outRun))
  const read = (match: RegExpMatchArray, index: number) => {
    const previous = Option.map(Arr.get(matches, index - 1), lastHandler)
    return readOut(match, Option.getOrElse(previous, emptyText))
  }
  const reading = (groups: Array<OriginCredit>) =>
    ({ ...emptyReading, groups })
  return Result.map(Result.all(Iterable.map(matches, read)), reading)
}

const emptyText = () => String.empty
const runOf = (match: RegExpMatchArray) => match[1] ?? String.empty
const lastHandler = (match: RegExpMatchArray) => String.slice(runOf(match), -1)

const readOut = (
  [, run = String.empty, code = batterCode]: RegExpMatchArray, previous: string,
) => {
  const chained = String.startsWith(run, previous) ? run :
    String.ReducerConcat.combineAll([previous, run])
  const group = readGroup(chained)
  if (Result.isFailure(group)) return Result.fail(group.failure)
  const origin = Rec.get(origins, code)
  const credit = (origin: RunnerOrigin): OriginCredit =>
    ({ origin, group: group.success, advance: false })
  return Result.map(Result.fromOption(origin, () =>
    new CreditsUnread({ detail: "outOrigin" })), credit)
}
const readAdvances = (text: string) => Result.map(
  Result.all(Iterable.map(Arr.filter<string>(advances(text), String.isNonEmpty),
    readAdvance)),
  Arr.flatten,
)

const readAdvance = (advance: string) => {
  const match = advancePattern.exec(advance)
  if (Predicate.isNull(match)) return unreadForm("advanceForm", advance)
  const [, code = String.empty, groups = String.empty] = match
  const origin = Rec.get(origins, code)
  if (Option.isNone(origin)) return unread("advanceOrigin")
  const matches = String.matchAll(groups, advanceGroup)
  const tokens = Arr.map(Arr.fromIterable(matches), runOf)
  const isCredit = (token: string) => !nonCreditGroup.test(token)
  return Result.all(Iterable.map(Arr.filter<string>(tokens, isCredit),
    advanceCredit(origin.value)))
}
const advanceCredit = (origin: RunnerOrigin) => (token: string) => {
  const credit = (group: typeof CreditGroup.Type): OriginCredit =>
    ({ origin, group, advance: true })
  return Result.map(readGroup(token), credit)
}
