import { Array as Arr, Match, Option, Result, String, Struct } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../domain/bases.ts"
import type { ExportPlay } from "../../domain/export.ts"
import type {
  BatterPlayOutcomes, RunnerOutcome,
} from "../../domain/outcomes.ts"
import { RbiMark, RunMark } from "../../domain/plays.ts"
import { baseDigits, originDigits } from "./digits.ts"
import {
  OutAdvanceWithMixedCredit, refuse, SafeAdvanceWithOutCredit, type Written,
} from "./errors.ts"
import { hasError, hasHandler, mixedCredit, parenthetical, writeCredit }
  from "./credits.ts"
import { checkOutCredits } from "./out-credits.ts"
import { writePart } from "./parts.ts"

const runMarks: Readonly<Record<RunMark, string>> = {
  [RunMark.enums.Unearned]: "(UR)",
  [RunMark.enums.TeamUnearned]: "(TUR)",
}
const rbiMarks: Readonly<Record<RbiMark, string>> = {
  [RbiMark.enums.Credited]: "(RBI)",
  [RbiMark.enums.Denied]: "(NR)",
}
/** Write only the stated outcomes in third, second, first, batter order. */
export const writeAdvances = (
  play: ExportPlay, outcomes: BatterPlayOutcomes,
  chain: ReadonlyArray<RunnerOrigin>, recordIndex: number,
): Written => {
  const origins = [
    Base.enums.Third, Base.enums.Second, Base.enums.First,
    RunnerOrigin.enums.Batter,
  ]
  const write = (origin: RunnerOrigin) => Option.map(
    outcomes[origin],
    (outcome) => writeAdvance(play, outcome, origin, recordIndex),
  )
  const advances = Arr.filter(origins, (origin) => !Arr.contains(chain, origin))
  return Result.map(
    Result.all(Arr.getSomes(Arr.map(advances, write))), joinAdvances,
  )
}

const joinAdvances = (advances: ReadonlyArray<string>) =>
  Arr.isReadonlyArrayEmpty(advances)
    ? String.empty : "." + Arr.join(advances, ";")

/** Render a single stated outcome and its credits and annotations. */
const writeAdvance = (
  play: ExportPlay, outcome: RunnerOutcome, origin: RunnerOrigin,
  recordIndex: number,
): Written => Result.gen(function* () {
  const field = `play.runners.${origin}`
  const original = {
    [RunnerOrigin.enums.Batter]: Option.none(), ...play.runners,
  }
  const errorOnPlay = Option.exists(original[origin], (each) =>
    Arr.some(each.credits, hasError))
  const destination = yield* writeDestination(outcome, recordIndex, field,
    errorOnPlay)
  const credits = String.ReducerConcat.combineAll(
    Arr.map(outcome.credits, writeCredit))
  const annotation = writeRunMarks(outcome)
  const reason = yield* Option.match(outcome.cause, {
    onNone: () => Result.succeed(String.empty),
    onSome: (part) => Result.map(
      writePart(part, recordIndex, `${field}.cause`), parenthetical,
    ),
  })
  yield* checkOutCredits(play, outcome, origin, recordIndex)
  return String.ReducerConcat.combineAll([
    originDigits[origin], destination, credits, annotation, reason,
  ])
})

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
  errorOnPlay: boolean,
): Written => {
  const hasCleanHandler = Arr.some(outcome.credits, hasHandler)
  if (hasCleanHandler && !errorOnPlay) {
    return refuse(SafeAdvanceWithOutCredit, recordIndex, `${field}.credits`,
      "A safe outcome cannot credit a clean out without an error")
  }
  const separator = Arr.some(outcome.credits, mixedCredit) ? "X" : "-"
  return Result.succeed(separator + base)
}

const writeDestination = (
  outcome: RunnerOutcome, recordIndex: number, field: string,
  errorOnPlay: boolean,
): Written => Match.valueTags(outcome, {
  [DestinationKind.enums.Out]: (outcome) =>
    outDestination(outcome, baseDigits[Struct.get(outcome, "at")],
      recordIndex, field),
  [DestinationKind.enums.Reached]: (outcome) =>
    safeDestination(outcome, baseDigits[outcome.base], recordIndex, field,
      errorOnPlay),
  [DestinationKind.enums.Home]: (outcome) =>
    safeDestination(outcome, "H", recordIndex, field, errorOnPlay),
})

const writeRunMarks = (outcome: RunnerOutcome): string =>
  Match.valueTags(outcome, {
    [DestinationKind.enums.Out]: () => String.empty,
    [DestinationKind.enums.Reached]: () => String.empty,
    [DestinationKind.enums.Home]: (run) =>
      String.ReducerConcat.combineAll(Arr.getSomes([
        Option.map(run.runMark, (mark) => runMarks[mark]),
        Option.map(run.rbi, (mark) => rbiMarks[mark]),
      ])),
  })
