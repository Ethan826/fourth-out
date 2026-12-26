import { Array as Arr, Number as Num, Option, Order, Record as Rec,
  type Reducer } from "effect"
import { constant } from "effect/Function"

/** Counts of named outcomes, readings or differences. */
export type Tally = Readonly<Record<string, number>>

/** A tally with no recorded names. */
export const emptyTally: Tally = Rec.empty()

/** Adds the counts of shared names and retains names unique to either tally. */
export const tallySum: Reducer.Reducer<Tally> =
  Rec.makeReducerUnion(Num.ReducerSum)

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
