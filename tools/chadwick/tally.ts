import { Array as Arr, Iterable, Number as Num, Option, Order, Record as Rec,
  type Reducer } from "effect"
import { constant } from "effect/Function"

/** Counts of named outcomes, readings or differences. */
export type Tally = Readonly<Record<string, number>>

/** A tally with no recorded names. */
export const emptyTally: Tally = Rec.empty()

/** Adds the counts of shared names and retains names unique to either tally. */
export const tallySum: Reducer.Reducer<Tally> =
  Rec.makeReducerUnion(Num.ReducerSum)

/** A value paired with the counts accumulated while finding it. */
export interface Counted<Value> {
  /** The value, including a refusal when the operation returns a Result. */
  readonly value: Value
  /** Counts in first occurrence order, including those before any refusal. */
  readonly tally: Tally
}

/** Pairs a value with its tally, empty when nothing was counted. */
export const counted = <Value>(
  value: Value, tally = emptyTally,
): Counted<Value> => ({ value, tally })

/** Counts each supplied name once, in encounter order. */
export const tallyNames = (...names: ReadonlyArray<string>): Tally =>
  Arr.reduce(names, emptyTally, increment)

/**
 * Sums counts by name in first-appearance order across tallies.
 * With no entries, the result is empty.
 */
export const totalTallies = (tallies: Iterable<Tally>): Tally => {
  const entries = Iterable.flatMap(tallies, Rec.toEntries)
  return Rec.map(Arr.groupBy(entries, tallyName), totalAmounts)
}

/** Records one additional occurrence of a name. */
export const increment = (tally: Tally, name: string): Tally => {
  const previous = Option.getOrElse(Rec.get(tally, name),
    constant(Num.ReducerSum.initialValue))
  return Rec.set(tally, name, previous + 1)
}

/** Lists counts in the legacy sort order of each entry's comma-joined text. */
export const sortedTally = (tally: Tally): Array<[string, number]> =>
  Arr.sort(Rec.toEntries(tally), Order.mapInput(Order.String, entryText))

const entryText = ([name, amount]: [string, number]): string =>
  `${name},${String(amount)}`

const tallyName = ([name]: [string, number]): string => name

const tallyAmount = ([, amount]: [string, number]): number => amount

const totalAmounts = (entries: ReadonlyArray<[string, number]>): number =>
  Num.ReducerSum.combineAll(Arr.map(entries, tallyAmount))
