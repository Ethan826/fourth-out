// Coherent stated outcomes for generated plays (T05's task, Properties):
// an outcome for every runner, each at or behind the runner ahead of
// him, so that third outs with crossings are often legal. Places are
// numbers: 0 the batter, 1 to 3 the bases, 4 home, an out its negative.
import {
  Base,
  PlateBase,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import type { Plain } from "../features/step-oracle.ts"
import { oneOf, shuffled, type Choose } from "./choices.ts"
import { home, out, reached } from "./plays.ts"

const baseList: ReadonlyArray<Base> = [
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** A base by number, 1 to 3. */
const baseAt = (place: number): Base => baseList[place - 1] ?? Base.enums.First

/** A place an out is made, by number, 1 to 4. */
const plateAt = (place: number) =>
  place >= 4 ? PlateBase.enums.HomePlate : baseAt(place)

/** The key of an origin by number: 0 the batter. */
const originKey = (origin: number): string =>
  origin === 0 ? RunnerOrigin.enums.Batter : baseAt(origin)

/**
 * Each runner's place, the lead runner first: safe at or behind the
 * runner ahead of him, or out at or one base past his own; at most the
 * outs left in the half, unless a runner has nowhere safe to go.
 */
const placesFor = (
  choose: Choose,
  plain: Plain,
  withBatter: boolean,
): Array<readonly [number, number]> => {
  const isOccupied = (each: number) => plain.bases[each - 1] !== undefined
  const origins = [3, 2, 1].filter(isOccupied)
  if (withBatter) origins.push(0)
  let limit = 5
  let outs = 0
  const outOdds = plain.outs === 2 ? 2 : 4
  const places: Array<readonly [number, number]> = []
  for (const origin of origins) {
    const lowest = Math.max(origin, 1)
    const safe = [1, 2, 3, 4].filter(
      (each) => each >= lowest && (each === 4 ? limit === 5 : each < limit),
    )
    const wantsOut = outs < 3 - plain.outs && choose(outOdds) === 0
    if (wantsOut || safe.length === 0) {
      outs += 1
      places.push([origin, -Math.min(lowest + choose(2), 4)])
      continue
    }
    const place = oneOf(choose, safe, lowest)
    if (place < 4) limit = place
    places.push([origin, place])
  }
  return places
}

/**
 * An outcome for every runner, and for the batter when `withBatter`,
 * the outs and crossings mostly in a random order, now and then a
 * broken one, and now and then an out with the force removed.
 */
export const coherentFor = (
  choose: Choose,
  plain: Plain,
  withBatter: boolean,
) => {
  const places = placesFor(choose, plain, withBatter)
  const moments = places.filter(([, place]) => place < 0 || place === 4)
  const ordered = choose(3) !== 0
  const numbers = shuffled(
    choose,
    moments.map((_, index) => index + 1),
  )
  if (choose(10) === 0 && numbers.length > 0) {
    numbers[0] = numbers.length > 1 ? (numbers[1] ?? 1) : 2
  }
  const orderOf = (origin: number) => {
    const index = moments.findIndex(([each]) => each === origin)
    return ordered && index >= 0 ? numbers[index] : undefined
  }
  const outcomeAt = ([origin, place]: readonly [number, number]) => {
    const order = orderOf(origin)
    const more = order === undefined ? {} : { order }
    if (place === 4) return home(order)
    if (place > 0) return reached(baseAt(place))
    const removed =
      choose(5) === 0 ? { forceRemovedAtOut: true as const } : {}
    return out(plateAt(-place), { ...more, ...removed })
  }
  return Object.fromEntries(
    places.map((each) => [originKey(each[0]), outcomeAt(each)] as const),
  )
}
