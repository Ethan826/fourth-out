import { Array as Arr, Boolean, Option, String } from "effect"
import type { CreditGroup, Handler } from "../../domain/outcomes.ts"
import { fielderDigits } from "./digits.ts"

type Group = typeof CreditGroup.Type
type FieldHandler = typeof Handler.Type

/** Parenthesize a group of Retrosheet field text. */
export const parenthetical = (text: string) => `(${text})`

/** Whether a group contains an error. */
export const hasError = (group: Group) =>
  Arr.some(group.handlers, (handler) => handler.madeError)

/** Whether a group contains a clean handler. */
export const hasHandler = (group: Group) =>
  Arr.some(group.handlers, (handler) => !handler.madeError)

/** A credit group in which an error cancels the out. */
export const mixedCredit = (group: Group) =>
  hasError(group) && hasHandler(group)

/** Put the first canceled out directly after X (T09a ruling 5). */
export const creditOrder = (credits: ReadonlyArray<Group>) => {
  const moveFirst = ([group, index]: readonly [Group, number]) =>
    Arr.prepend(Arr.remove(credits, index), group)
  return Option.match(Arr.findFirstWithIndex(credits, mixedCredit), {
    onNone: () => credits,
    onSome: moveFirst,
  })
}

const writeHandler = (handler: FieldHandler) =>
  String.ReducerConcat.combineAll([
    Boolean.match(handler.madeError, {
      onTrue: () => "E", onFalse: () => String.empty,
    }),
    fielderDigits[handler.position],
  ])

/** Spell a credit group, preserving handler order and the throwing mark. */
export const writeCredit = (credit: Group) =>
  parenthetical(writeCreditBody(credit))

/** Spell the ordered handlers and throwing flag without parentheses. */
export const writeCreditBody = (credit: Group) =>
  String.ReducerConcat.combineAll([
    ...Arr.map(credit.handlers, writeHandler),
    Boolean.match(credit.throwingError, {
      onTrue: () => "/TH", onFalse: () => String.empty,
    }),
  ])
