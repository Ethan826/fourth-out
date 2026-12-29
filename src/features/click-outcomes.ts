import {
  Array as Arr, Equal, Match, Option, Predicate, Record as Rec, Struct,
} from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from "../domain/bases.ts"
import { ClickEntryKind, type ClickEntry } from "../domain/click-play.ts"
import type { LikelyPlace } from "../domain/likely-results.ts"
import {
  PlayOrder, type BatterPlayOutcomes, type RunnerOutcome,
} from "../domain/outcomes.ts"
import type { Destination, ResolvedDestination } from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import type { ClickPlaces, Participant } from "./click-entry.ts"
import { crossed, isCrossing, outAt, reachedAt } from "./places.ts"
import type { Play } from "./play-terms.ts"
import { outsPerHalf, resolveOutcomes } from "./resolve.ts"
import { claimsOf } from "./runner-claims.ts"

const destination = DestinationKind.enums
type Credits = RunnerOutcome["credits"]
type CreditFor = (origin: RunnerOrigin, place: LikelyPlace) => Credits
type OrderFor = (origin: RunnerOrigin) => Option.Option<typeof PlayOrder.Type>

/** The destination a place states, independent of its fielding credits. */
export const destinationFor = ({ base, retired }: LikelyPlace): Destination =>
  retired ? outAt(base) :
    base === PlateBase.enums.HomePlate ? crossed : reachedAt(base)

/** Read a resolved place for an entry without assigning a new error. */
export const likelyPlaceOf = (end: ResolvedDestination): LikelyPlace =>
  Match.value(end).pipe(
    Match.tag(destination.Reached, ({ base }) =>
      ({ base, retired: false, onError: false })),
    Match.tag(destination.Out, (out) =>
      ({ base: Struct.get(out, "at"), retired: true, onError: false })),
    Match.tag(destination.Home, () =>
      ({ base: PlateBase.enums.HomePlate, retired: false, onError: false })),
    Match.exhaustive,
  )

/** Empty stated outcomes for querying the step's usual destinations. */
export const unstated: BatterPlayOutcomes = {
  [RunnerOrigin.enums.Batter]: Option.none(),
  [RunnerOrigin.enums.First]: Option.none(),
  [RunnerOrigin.enums.Second]: Option.none(),
  [RunnerOrigin.enums.Third]: Option.none(),
}

/** Give orders only when an ending half has crossings to score. */
export const ordersFor = (
  state: GameState, entry: ClickEntry, { people, outs }: ClickPlaces,
  chain: ReadonlyArray<RunnerOrigin>,
): OrderFor => {
  const crossings = Arr.reverse(Arr.map(Arr.filter(people, crosses), originOf))
  if (Arr.isReadonlyArrayEmpty(crossings) ||
    state.outs + Arr.length(outs) < outsPerHalf) return Option.none
  const ordered = Predicate.isTagged(entry, ClickEntryKind.enums.HandSet)
    ? entry.outOrder : Arr.dedupe(Arr.appendAll(chain, Arr.reverse(outs)))
  const moments = Arr.appendAll(Arr.dropRight(ordered, 1),
    Arr.appendAll(crossings, Arr.fromOption(Arr.last(ordered))))
  return (origin) => Option.flatMap(
    Arr.findFirstIndex(moments, (each) => each === origin),
    (index) => PlayOrder.makeOption(index + 1),
  )
}

const crosses = ([, place]: Participant) => isCrossing(destinationFor(place))
const originOf = ([origin]: Participant) => origin

/** State changed destinations and any order, credit or force removal. */
export const outcomesFor = (
  state: GameState, play: Play, places: ClickPlaces, orderFor: OrderFor,
  creditFor: CreditFor, forceRemoved: Option.Option<RunnerOrigin>,
): BatterPlayOutcomes => {
  const claims = claimsOf(play.stated, play.parts)
  const award = play.awardFor(claims)
  const defaults = resolveOutcomes(state, claims, play.batter, award)
  const placesByOrigin = Rec.fromEntries(places.people)
  const outcomeFor = (
    _empty: Option.Option<RunnerOutcome>, origin: RunnerOrigin,
  ) =>
    Option.flatMap(Rec.get(placesByOrigin, origin), (place) => statedOutcome(
      destinationFor(place),
      Option.map(defaults[origin], (each) => each.destination),
      orderFor(origin), creditFor(origin, place),
      Option.contains(forceRemoved, origin),
    ))
  return Rec.map(unstated, outcomeFor)
}

const statedOutcome = (
  end: Destination, usual: Option.Option<ResolvedDestination>,
  order: ReturnType<OrderFor>, credits: Credits, forceRemoved: boolean,
): Option.Option<RunnerOutcome> => {
  const matches = Option.exists(usual, (each) =>
    isCrossing(end) ? isCrossing(each) : Equal.equals(each, end))
  if (matches && Arr.isReadonlyArrayEmpty(credits) &&
    Option.isNone(order) && !forceRemoved) return Option.none()
  return Option.some(describeOutcome(end, order, credits, forceRemoved))
}

const describeOutcome = (
  end: Destination, order: ReturnType<OrderFor>,
  credits: Credits, forceRemoved: boolean,
): RunnerOutcome => {
  const facts = { credits, cause: Option.none() }
  return Match.value(end).pipe(
    Match.tag(destination.Reached, (each) => ({ ...each, ...facts })),
    Match.tag(destination.Home, (each) => ({
      ...each, ...facts, order, runMark: Option.none(), rbi: Option.none(),
    })),
    Match.tag(destination.Out, (each) => ({
      ...each, ...facts, order,
      forceRemovedAtOut: forceRemoved ? Option.some<true>(true) : Option.none(),
    })),
    Match.exhaustive,
  )
}
