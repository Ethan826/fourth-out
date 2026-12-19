import { Data, Result, String } from "effect"

const lineBreakReason = "LineBreak"
const doubleQuoteReason = "DoubleQuote"
const commaReason = "Comma"

/** Location and explanation of a refused field (T09a ruling 7). */
export interface RefusalFields {
  /** Zero-based record index, zero for a standalone field. */
  readonly recordIndex: number
  /** Path to the refused field within its record. */
  readonly field: string
  /** Reason the supplied value has no supported spelling. */
  readonly reason: string
}

/** A text field contains a forbidden character (T09a ruling 2). */
export class RetrosheetFieldRefused extends Data.TaggedError(
  "RetrosheetFieldRefused",
)<RefusalFields> {}

/** A batter result requires a fielder, but none is supplied. */
export class MissingBatterFielder extends Data.TaggedError(
  "MissingBatterFielder",
)<RefusalFields> {}

/** A batter result names fielders where its syntax has no fielders. */
export class UnexpectedBatterFielders extends Data.TaggedError(
  "UnexpectedBatterFielders",
)<RefusalFields> {}

/** An error has more than one fielder. */
export class MultipleErrorFielders extends Data.TaggedError(
  "MultipleErrorFielders",
)<RefusalFields> {}

/** Interference must name exactly one interfering fielder. */
export class InterferenceFielderCount extends Data.TaggedError(
  "InterferenceFielderCount",
)<RefusalFields> {}

/** A runner part names fielders where its syntax has no fielders. */
export class UnexpectedRunnerFielders extends Data.TaggedError(
  "UnexpectedRunnerFielders",
)<RefusalFields> {}

/** A caught stealing or pickoff part lacks its required fielders. */
export class MissingRunnerFielders extends Data.TaggedError(
  "MissingRunnerFielders",
)<RefusalFields> {}

/** A stated out has no fielding credits anywhere on the play (T09e R4). */
export class MissingOutFielders extends Data.TaggedError(
  "MissingOutFielders",
)<RefusalFields> {}

/** A safe outcome credits a clean out and has no erring handler. */
export class SafeAdvanceWithOutCredit extends Data.TaggedError(
  "SafeAdvanceWithOutCredit",
)<RefusalFields> {}

/** An out's credit group contains both clean handling and an error. */
export class OutAdvanceWithMixedCredit extends Data.TaggedError(
  "OutAdvanceWithMixedCredit",
)<RefusalFields> {}

/** A batted-ball location contains characters outside its allowed syntax. */
export class InvalidBattedBallLocation extends Data.TaggedError(
  "InvalidBattedBallLocation",
)<RefusalFields> {}

/** A signaled intentional walk lacks its number of awards. */
export class MissingWalkAwards extends Data.TaggedError(
  "MissingWalkAwards",
)<RefusalFields> {}

/** A signaled walk's award count lies outside one through four. */
export class InvalidWalkAwards extends Data.TaggedError(
  "InvalidWalkAwards",
)<RefusalFields> {}

/** An award count is present without a signaled walk. */
export class UnexpectedWalkAwards extends Data.TaggedError(
  "UnexpectedWalkAwards",
)<RefusalFields> {}

/** All the writing refusals of T09a rulings 2 and 6. */
export type RetrosheetRefusal =
  | RetrosheetFieldRefused
  | MissingBatterFielder
  | UnexpectedBatterFielders
  | MultipleErrorFielders
  | InterferenceFielderCount
  | UnexpectedRunnerFielders
  | MissingRunnerFielders
  | MissingOutFielders
  | SafeAdvanceWithOutCredit
  | OutAdvanceWithMixedCredit
  | InvalidBattedBallLocation
  | MissingWalkAwards
  | InvalidWalkAwards
  | UnexpectedWalkAwards

/** The text of a record or field, or its first refusal. */
export type Written = Result.Result<string, RetrosheetRefusal>

/** Refuse a fact whose text would change its meaning. */
export const refuse = (
  ErrorType: new (fields: RefusalFields) => RetrosheetRefusal,
  recordIndex: number, field: string, reason: string,
) => Result.fail(new ErrorType({ recordIndex, field, reason }))

/** Check a text field and supply its quotes where required (ruling 2). */
export const writeText = (
  recordIndex: number, field: string, value: string, quoted = false,
): Written => {
  if (/[\r\n\u2028\u2029]/u.test(value)) {
    return refuse(RetrosheetFieldRefused, recordIndex, field, lineBreakReason)
  }
  if (String.includes(value, '"')) {
    return refuse(RetrosheetFieldRefused, recordIndex, field, doubleQuoteReason)
  }
  if (!quoted && String.includes(value, ",")) {
    return refuse(RetrosheetFieldRefused, recordIndex, field, commaReason)
  }
  return Result.succeed(quoted ? `"${value}"` : value)
}
