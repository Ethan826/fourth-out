import { Array as Arr, Option, Predicate, Struct } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from "./bases.ts"
import type { ExportBatterPlay } from "./export-records.ts"
import type { RunnerOutcome } from "./outcomes.ts"
import { BatterResult } from "./plays.ts"
import type { FieldingPosition } from "./positions.ts"

type Play = typeof ExportBatterPlay.Type
type Link = readonly [Base, ReadonlyArray<FieldingPosition>]

const next: Readonly<Record<Base, PlateBase>> = {
  [Base.enums.First]: Base.enums.Second,
  [Base.enums.Second]: Base.enums.Third,
  [Base.enums.Third]: PlateBase.enums.HomePlate,
}

/** Origins of the consecutive credited outs in the main part (T09e R1).
 * Empty when the batter's credits cannot follow the runner chain, except
 * when T09g R1 allows his credited out to be written as an advance.
 */
export const mainOutOrigins = (play: Play): ReadonlyArray<Base> => {
  if (play.result !== BatterResult.enums.FieldedOut ||
    (!batterOutOnAdvance(play) &&
      Option.exists(play.runners[RunnerOrigin.enums.Batter], hasOutCredits))) {
    return Arr.empty()
  }
  const origins = [Base.enums.Third, Base.enums.Second, Base.enums.First]
  const links = Arr.reduce(origins, Arr.empty<Link>(), addLink(play))
  const previous = lastPutout(links)
  return connects(previous, play.fielders)
    ? Arr.map(links, ([origin]) => origin)
    : Arr.empty()
}

/** Whether a fielded out with no main batter fielders states a batter out
 * with a clean credit group, eligible to follow a runner chain (T09g R1).
 */
export const batterOutOnAdvance = (play: Play): boolean =>
  play.result === BatterResult.enums.FieldedOut &&
  Arr.isReadonlyArrayEmpty(play.fielders) &&
  Option.exists(play.runners[RunnerOrigin.enums.Batter], (outcome) =>
    Predicate.isTagged(outcome, DestinationKind.enums.Out) &&
    hasOutCredits(outcome))

const hasOutCredits = (outcome: RunnerOutcome) =>
  Arr.some(outcome.credits, (group) =>
    Arr.every(group.handlers, (handler) => !handler.madeError))

const lastPutout = (links: ReadonlyArray<Link>) =>
  Option.flatMap(Arr.last(links), ([, fielders]) => Arr.last(fielders))

const connects = (
  previous: Option.Option<FieldingPosition>,
  fielders: ReadonlyArray<FieldingPosition>,
) => Option.isNone(previous) || Arr.isReadonlyArrayEmpty(fielders) ||
  Option.exists(Arr.head(fielders), (first) =>
    Option.contains(previous, first))

const addLink = (play: Play) =>
  (links: ReadonlyArray<Link>, origin: Base): ReadonlyArray<Link> => {
    const fielders = Option.flatMap(play.runners[origin], nextOut(origin))
    const connected = Option.filter(fielders, (each) =>
      connects(lastPutout(links), each))
    return Option.match(connected, {
      onNone: () => links,
      onSome: (each) => Arr.append(links, [origin, each]),
    })
  }

/** A next-base out with one clean group and no separate cause can chain. */
const nextOut = (origin: Base) => (outcome: RunnerOutcome) => {
  if (!Predicate.isTagged(outcome, DestinationKind.enums.Out) ||
    Struct.get(outcome, "at") !== next[origin] ||
    Option.isSome(outcome.cause) ||
    Arr.length(outcome.credits) !== 1) {
    return Option.none()
  }
  const clean = Option.filter(Arr.head(outcome.credits), (group) =>
    !group.throwingError &&
    Arr.every(group.handlers, (each) => !each.madeError))
  return Option.map(clean, (group) =>
    Arr.map(group.handlers, (handler) => handler.position))
}
