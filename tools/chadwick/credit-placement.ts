import { Array as Arr, Option, Predicate, Result, String } from "effect"
import { DestinationKind, RunnerOrigin, PlateBase } from
  "../../src/domain/bases.ts"
import { BatterPlay, GameEventKind, RunnerPlay, type GameEvent } from
  "../../src/domain/events.ts"
import type { RunnerOutcome, CreditGroup } from "../../src/domain/outcomes.ts"
import { BatterResult, RunnerPlayKind } from "../../src/domain/plays.ts"
import { implicationOf, type RunnerPlayPart } from
  "../../src/domain/runner-parts.ts"
import { baseCodes } from "./columns.ts"
import { CreditsUnread, type CreditText, type PartCredit } from
  "./credit-text.ts"

type Play = typeof BatterPlay.Type | typeof RunnerPlay.Type
type Group = typeof CreditGroup.Type

const batterOrigin = RunnerOrigin.enums.Batter
const out = DestinationKind.enums.Out
const kinds = RunnerPlayKind.enums
const pickoffCode = "PO"
const caughtStealingCode = "CS"
const pickoffCaughtStealingCode = "POCS"
const targets = { ...baseCodes, H: PlateBase.enums.HomePlate }

/** Whether any handler in a credit group was charged with an error. */
export const hasError = (group: Group): boolean =>
  group.handlers.some((handler) => handler.madeError)

/** Places each supported credit on exactly one field of the decoded play. */
export const placeCredits = (
  event: GameEvent, reading: CreditText,
): Result.Result<GameEvent, CreditsUnread> => {
  if (!Predicate.isTagged(event, GameEventKind.enums.BatterPlay) &&
      !Predicate.isTagged(event, GameEventKind.enums.RunnerPlay)) {
    return unread("nonPlay")
  }
  const runners = placedRunners(event, reading)
  if (Result.isFailure(runners)) return Result.fail(runners.failure)
  const parts = placedParts(event, reading)
  if (Result.isFailure(parts)) return Result.fail(parts.failure)
  if (Predicate.isTagged(event, GameEventKind.enums.BatterPlay)) {
    if (reading.groups.some((credit) => credit.origin === batterOrigin &&
      !credit.advance && hasError(credit.group)) &&
      (event.result !== BatterResult.enums.FieldedOut ||
        !Option.exists(event.runners[batterOrigin], (outcome) =>
          !Predicate.isTagged(outcome, out)))) return unread("outcomePlacement")
    return Result.succeed({ ...event, runners: {
      ...runners.success, [batterOrigin]: batterOutcome(event, reading),
    }, fielders: batterFielders(event, reading), alongside: parts.success })
  }
  if (!Arr.isArrayNonEmpty(parts.success)) return unread("missingParts")
  return Result.succeed({ ...event, runners: runners.success,
    parts: parts.success })
}

const unread = (detail: string) => Result.fail(new CreditsUnread({ detail }))

const outcomeOf = (event: Play, origin: RunnerOrigin) =>
  origin === batterOrigin ?
    (Predicate.isTagged(event, GameEventKind.enums.BatterPlay) ?
      event.runners[batterOrigin] : Option.none<RunnerOutcome>()) :
    event.runners[origin]

const tokenOf = (part: RunnerPlayPart): string => {
  if (Predicate.isTagged(part, kinds.Pickoff)) {
    return String.ReducerConcat.combineAll([pickoffCode, baseCode(part.base)])
  }
  if (Predicate.isTagged(part, kinds.CaughtStealing)) {
    return String.ReducerConcat.combineAll([
      caughtStealingCode, baseCode(part.base),
    ])
  }
  if (Predicate.isTagged(part, kinds.PickoffCaughtStealing)) {
    return String.ReducerConcat.combineAll([
      pickoffCaughtStealingCode, baseCode(part.base),
    ])
  }
  return String.empty
}

const baseCode = (base: PlateBase): string =>
  Option.match(Arr.findFirst(Object.entries(targets), ([, target]) =>
    target === base), {
    onNone: () => String.empty,
    onSome: ([code]) => code,
  })

const partsOf = (event: Play): ReadonlyArray<RunnerPlayPart> =>
  Predicate.isTagged(event, GameEventKind.enums.BatterPlay) ?
    event.alongside : event.parts

const partOrigin = (part: RunnerPlayPart) =>
  Option.map(implicationOf(part), ([origin]) => origin)

const partFor = (event: Play, credit: PartCredit) =>
  partsOf(event).find((part) => tokenOf(part) === credit.token)

const partGroups = (event: Play, origin: RunnerOrigin, reading: CreditText) =>
  reading.parts.filter((credit) => {
    const part = partFor(event, credit)
    return part !== undefined && Option.contains(partOrigin(part), origin)
  }).map((credit) => credit.group)

/** An explicit advance out owns the credit instead of the runner part. */
const textGroups = (origin: RunnerOrigin, reading: CreditText) =>
  reading.groups.filter((credit) => credit.origin === origin)

const groupsFor = (event: Play, origin: RunnerOrigin, reading: CreditText) =>
  [...partGroups(event, origin, reading).filter(hasError),
    ...textGroups(origin, reading).map((credit) => credit.group)]

const validGroups = (outcome: Option.Option<RunnerOutcome>,
  groups: ReadonlyArray<Group>,
): boolean => Arr.isReadonlyArrayEmpty(groups) || (Option.isSome(outcome) &&
  (Predicate.isTagged(outcome.value, out) ?
    Arr.length(groups.filter((group) => !hasError(group))) <= 1 :
    groups.every(hasError)))

const placedRunners = (event: Play, reading: CreditText) => {
  const refused = (origin: RunnerOrigin) =>
    !validGroups(outcomeOf(event, origin), groupsFor(event, origin, reading))
  const firstRefusal = Arr.findFirst(Object.values(RunnerOrigin.enums), refused)
  if (Option.isSome(firstRefusal)) return unread("outcomePlacement")
  const { First, Second, Third } = RunnerOrigin.enums
  return Result.succeed({
    [First]: placedOutcome(event, First, reading),
    [Second]: placedOutcome(event, Second, reading),
    [Third]: placedOutcome(event, Third, reading),
  })
}

const placedOutcome = (event: Play, origin: RunnerOrigin,
  reading: CreditText) => Option.map(outcomeOf(event, origin), (outcome) =>
  ({ ...outcome, credits: groupsFor(event, origin, reading) }))

const mainBatterGroup = (reading: CreditText) =>
  textGroups(batterOrigin, reading).find((credit) =>
    !credit.advance && !hasError(credit.group))

const batterFielders = (event: typeof BatterPlay.Type, reading: CreditText) =>
  mainBatterGroup(reading)?.group.handlers.map((handler) => handler.position) ??
    (event.result === BatterResult.enums.FieldedOut &&
      !Option.exists(event.runners[batterOrigin], Predicate.isTagged(out)) ?
      Arr.empty() : reading.fielders)

const batterOutcome = (event: typeof BatterPlay.Type, reading: CreditText) =>
  Option.map(event.runners[batterOrigin], (outcome) => ({
    ...outcome, credits: textGroups(batterOrigin, reading)
      .filter((credit) => credit.advance || hasError(credit.group))
      .map((credit) => credit.group),
  }))

const placedParts = (event: Play, reading: CreditText) => {
  const refusal = (credit: PartCredit) => partRefusal(event, credit)
  const firstRefusal = Arr.findFirst(reading.parts, refusal)
  if (Option.isSome(firstRefusal)) return unread(firstRefusal.value)
  return Result.succeed(partsOf(event).map((part) =>
    ({ ...part, fielders: partFielders(part, reading) })))
}

/** Reads a part's placement refusal in the order of its prerequisites. */
const partRefusal = (
  event: Play, credit: PartCredit,
): Option.Option<string> => {
  const part = partFor(event, credit)
  if (part === undefined) return Option.some("partPlacement")
  const origin = partOrigin(part)
  if (Option.isNone(origin)) return Option.some("partOrigin")
  const outcome = outcomeOf(event, origin.value)
  if (Option.isNone(outcome) || hasError(credit.group) ===
      Predicate.isTagged(outcome.value, out)) return Option.some("partOutcome")
  return Option.none()
}

const partFielders = (part: RunnerPlayPart, reading: CreditText) => {
  const credit = reading.parts.find((each) => each.token === tokenOf(part))
  if (credit === undefined || hasError(credit.group)) return Arr.empty()
  const origin = partOrigin(part)
  if (Option.isSome(origin) && textGroups(origin.value, reading)
    .some((each) => !hasError(each.group))) return Arr.empty()
  return credit.group.handlers.map((handler) => handler.position)
}
