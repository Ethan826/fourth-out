import { Array as Arr, Equivalence, Option } from "effect"
import { RunnerOrigin, type PlateBase } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import type { ClickEntry, PlayClick } from "../domain/click-play.ts"
import type { LikelyPlace } from "../domain/likely-results.ts"
import { FieldingPosition } from "../domain/positions.ts"

const batter = RunnerOrigin.enums.Batter
const button = ClickButton.enums
const fielder = FieldingPosition.enums
const doublePlayOuts = 2
/**
 * Minimum fielders for reordering under rule 4 of “The list” in the
 * click-entry design.
 */
const minimumDoublePlayFielders = 2
const samePlace: Equivalence.Equivalence<LikelyPlace> = Equivalence.Struct({
  base: Equivalence.strictEqual(),
  retired: Equivalence.strictEqual(),
  onError: Equivalence.strictEqual(),
})
const sameBatter = Option.makeEquivalence(samePlace)
const sameRunners = Arr.makeEquivalence(samePlace)
const samePartBases = Option.makeEquivalence(
  Arr.makeEquivalence(Equivalence.strictEqual<PlateBase>()),
)
const sameOrder = Arr.makeEquivalence(Equivalence.strictEqual<RunnerOrigin>())

/**
 * Keep the earliest equivalent entry, then trade slots for reversed double
 * plays when at least two fielders handled the ball. The caller passes
 * fielders with adjacent repeats removed.
 */
export const rankClickEntries = (
  click: PlayClick, entries: ReadonlyArray<ClickEntry>,
) => {
  const unique = Arr.dedupeWith(entries, sameClickEntry)
  if (click.button !== button.Ground && click.button !== button.Bunt) {
    return unique
  }
  const { fielders } = click
  if (Arr.length(fielders) < minimumDoublePlayFielders) return unique
  const last = Arr.last(fielders)
  if (Option.contains(last, fielder.FirstBase)) {
    return preferBatterOrder(unique, false)
  }
  if (Option.contains(last, fielder.Shortstop)) {
    return preferBatterOrder(unique, true)
  }
  return unique
}

const substantialOrder = ({ outOrder }: ClickEntry) =>
  Arr.length(outOrder) < doublePlayOuts ? Arr.empty<RunnerOrigin>() : outOrder

const sameClickEntry = (left: ClickEntry, right: ClickEntry): boolean =>
  samePlaces(left, right) &&
  sameOrder(substantialOrder(left), substantialOrder(right))

const samePlaces = (left: ClickEntry, right: ClickEntry) =>
  sameBatter(left.batter, right.batter) &&
  sameRunners(left.runners, right.runners) &&
  samePartBases(left.partBases, right.partBases)

const isRetired = ({ retired }: LikelyPlace) => retired

const isBatterDoublePlay = (entry: ClickEntry) =>
  Arr.length(entry.outOrder) === doublePlayOuts &&
  Arr.contains(entry.outOrder, batter) &&
  Option.exists(entry.batter, isRetired) &&
  Arr.length(Arr.filter(entry.runners, isRetired)) === 1

const reverseOf = (entry: ClickEntry, candidate: ClickEntry) =>
  samePlaces(entry, candidate) &&
  sameOrder(Arr.reverse(entry.outOrder), candidate.outOrder)

const preferBatterOrder = (
  entries: ReadonlyArray<ClickEntry>, batterFirst: boolean,
) => Arr.map(entries, (entry, index) => {
  if (!isBatterDoublePlay(entry)) return entry
  const preferred =
    Option.contains(Arr.head(entry.outOrder), batter) === batterFirst
  const swapped = Arr.findFirst(entries, (candidate, otherIndex) =>
    (preferred ? otherIndex < index : otherIndex > index) &&
    reverseOf(entry, candidate))
  return Option.getOrElse(swapped, () => entry)
})
