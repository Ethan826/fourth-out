import { Array as Arr, Match, Option, Result, Struct } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../domain/bases.ts"
import type {
  BatterPlayOutcomes, CreditGroup as CreditSchema, Handler as HandlerSchema,
  RunnerOutcome, RunnerPlayOutcomes,
} from "../../domain/outcomes.ts"
import { RbiMark, RunMark } from "../../domain/plays.ts"
import { baseDigits, fielderDigits, originDigits } from "./digits.ts"
import {
  OutAdvanceWithMixedCredit, refuse, SafeAdvanceWithOutCredit, type Written,
} from "./errors.ts"
import { parenthetical, writePart } from "./parts.ts"

const runMarks: Readonly<Record<RunMark, string>> = {
  [RunMark.enums.Unearned]: "(UR)",
  [RunMark.enums.TeamUnearned]: "(TUR)",
}
const rbiMarks: Readonly<Record<RbiMark, string>> = {
  [RbiMark.enums.Credited]: "(RBI)",
  [RbiMark.enums.Denied]: "(NR)",
}
type Handler = typeof HandlerSchema.Type
type CreditGroup = typeof CreditSchema.Type

/** Write only the stated outcomes in third, second, first, batter order. */
export const writeAdvances = (
  runners: RunnerPlayOutcomes | BatterPlayOutcomes, recordIndex: number,
): Written => {
  const origins = [
    Base.enums.Third, Base.enums.Second, Base.enums.First,
    RunnerOrigin.enums.Batter,
  ]
  const outcomes: BatterPlayOutcomes = {
    [RunnerOrigin.enums.Batter]: Option.none(), ...runners,
  }
  const write = (origin: RunnerOrigin) => Option.map(
    outcomes[origin],
    (outcome) => writeAdvance(outcome, origin, recordIndex),
  )
  return Result.map(
    Result.all(Arr.getSomes(Arr.map(origins, write))), joinAdvances,
  )
}

const joinAdvances = (advances: ReadonlyArray<string>) =>
  Arr.isReadonlyArrayEmpty(advances) ? "" : "." + Arr.join(advances, ";")

/** Render a single stated outcome and its credits and annotations. */
const writeAdvance = (
  outcome: RunnerOutcome, origin: RunnerOrigin, recordIndex: number,
): Written => Result.gen(function* () {
  const field = `play.runners.${origin}`
  const destination = yield* writeDestination(outcome, recordIndex, field)
  const credits = Arr.join(Arr.map(creditOrder(outcome.credits), writeCredit),
    "")
  const annotation = writeRunMarks(outcome)
  const reason = yield* Option.match(outcome.cause, {
    onNone: () => Result.succeed(""),
    onSome: (part) => Result.map(
      writePart(part, recordIndex, `${field}.cause`), parenthetical,
    ),
  })
  return originDigits[origin] + destination + credits + annotation + reason
})

const erred = (handler: Handler) => handler.madeError
const handled = (handler: Handler) => !handler.madeError
const hasError = (group: CreditGroup) => Arr.some(group.handlers, erred)
const hasHandler = (group: CreditGroup) => Arr.some(group.handlers, handled)
const mixedCredit = (group: CreditGroup) => hasError(group) && hasHandler(group)

/** Put the first canceled out directly after X, as required by ruling 5. */
const creditOrder = (credits: ReadonlyArray<CreditGroup>) => {
  const moveFirst = ([group, index]: readonly [CreditGroup, number]) =>
    Arr.prepend(Arr.remove(credits, index), group)
  return Option.match(Arr.findFirstWithIndex(credits, mixedCredit), {
    onNone: () => credits,
    onSome: moveFirst,
  })
}

/** An error within the same group as an out cancels that out (section 7.5). */
const outDestination = (
  outcome: RunnerOutcome, base: string, recordIndex: number, field: string,
): Written =>
  Arr.some(outcome.credits, mixedCredit)
    ? refuse(OutAdvanceWithMixedCredit, recordIndex, `${field}.credits`,
      "An error in the same credit group cancels the out")
    : Result.succeed("X" + base)

/** A safe advance can use X only for a putout canceled by an error. */
const safeDestination = (
  outcome: RunnerOutcome, base: string, recordIndex: number, field: string,
): Written => {
  const hasCleanHandler = Arr.some(outcome.credits, hasHandler)
  const hasErringHandler = Arr.some(outcome.credits, hasError)
  if (hasCleanHandler && !hasErringHandler) {
    return refuse(SafeAdvanceWithOutCredit, recordIndex, `${field}.credits`,
      "A safe outcome cannot credit a clean out without an error")
  }
  const separator = Arr.some(outcome.credits, mixedCredit) ? "X" : "-"
  return Result.succeed(separator + base)
}

const writeDestination = (
  outcome: RunnerOutcome, recordIndex: number, field: string,
): Written => Match.valueTags(outcome, {
  [DestinationKind.enums.Out]: (outcome) =>
    outDestination(outcome, baseDigits[Struct.get(outcome, "at")],
      recordIndex, field),
  [DestinationKind.enums.Reached]: (outcome) =>
    safeDestination(outcome, baseDigits[outcome.base], recordIndex, field),
  [DestinationKind.enums.Home]: (outcome) =>
    safeDestination(outcome, "H", recordIndex, field),
})

const writeHandler = (handler: Handler) =>
  (handler.madeError ? "E" : "") + fielderDigits[handler.position]

const writeCredit = (credit: CreditGroup) =>
  parenthetical(Arr.join(Arr.map(credit.handlers, writeHandler), "") +
    (credit.throwingError ? "/TH" : ""))

const writeRunMarks = (outcome: RunnerOutcome): string =>
  Match.valueTags(outcome, {
    [DestinationKind.enums.Out]: () => "",
    [DestinationKind.enums.Reached]: () => "",
    [DestinationKind.enums.Home]: (run) =>
      Option.getOrElse(Option.map(run.runMark, (mark) => runMarks[mark]),
        () => "") +
      Option.getOrElse(Option.map(run.rbi, (mark) => rbiMarks[mark]), () => ""),
  })
