/**
 * The order of the places a runner can be: the batter at the plate, the
 * three bases, and home, and the destinations built from them (design
 * section 7.6). Every comparison of how far a runner went reads these.
 */
import { Match, Option, Struct, type Array as Arr } from "effect"
import {
  Bases,
  DestinationKinds,
  PlateBases,
  RunnerOrigins,
  type Base,
  type PlateBase,
  type RunnerOrigin,
} from "../domain/bases.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import type { Destination } from "../domain/resolution.ts"

/** The rank of the batter at the plate, before first. */
const atPlate = 0

/** The rank of first base. */
const atFirst = 1

/** The rank of second base. */
const atSecond = 2

/** The rank of third base. */
const atThird = 3

/** The rank of home, after third. */
const atHome = 4

/** The bases in order, first to third. */
export const baseOrder: Arr.NonEmptyReadonlyArray<Base> = [
  Bases.First,
  Bases.Second,
  Bases.Third,
]

/** The origins in order, the batter first: the order refusals list them. */
export const originOrder: Arr.NonEmptyReadonlyArray<RunnerOrigin> = [
  RunnerOrigins.Batter,
  Bases.First,
  Bases.Second,
  Bases.Third,
]

/** How far along each origin is, the batter at the plate first. */
export const originRank: Readonly<Record<RunnerOrigin, number>> = {
  [RunnerOrigins.Batter]: atPlate,
  [Bases.First]: atFirst,
  [Bases.Second]: atSecond,
  [Bases.Third]: atThird,
}

/** How far along each place an out can be made is, home plate last. */
const plateBaseRank: Readonly<Record<PlateBase, number>> = {
  [Bases.First]: atFirst,
  [Bases.Second]: atSecond,
  [Bases.Third]: atThird,
  [PlateBases.HomePlate]: atHome,
}

/** Across the plate. */
export const crossed: Destination = { _tag: DestinationKinds.Home }

/** The destination one base ahead of each base: third's is home. */
export const oneBaseAhead: Readonly<Record<Base, Destination>> = {
  [Bases.First]: { _tag: DestinationKinds.Reached, base: Bases.Second },
  [Bases.Second]: { _tag: DestinationKinds.Reached, base: Bases.Third },
  [Bases.Third]: crossed,
}

/** Safe at a base. */
export const reachedAt = (base: Base): Destination => ({
  _tag: DestinationKinds.Reached,
  base,
})

/** Put out at a place. */
export const outAt = (at: PlateBase): Destination => ({
  _tag: DestinationKinds.Out,
  at,
})

/**
 * How far a destination is along the bases: a base's rank, home's for a
 * crossing, and for an out the rank of the place it was made.
 */
export const destinationRank = (destination: Destination): number =>
  Match.value(destination).pipe(
    Match.tag(DestinationKinds.Reached, ({ base }) => plateBaseRank[base]),
    Match.tag(DestinationKinds.Home, () => atHome),
    Match.tag(DestinationKinds.Out, (out) => plateBaseRank[placeOf(out)]),
    Match.exhaustive,
  )

/** Whether a destination is an out. */
export const isOut = (destination: Destination): boolean =>
  Match.value(destination).pipe(
    Match.tag(DestinationKinds.Out, () => true),
    Match.orElse(() => false),
  )

/** Whether a destination is a crossing of the plate. */
export const isCrossing = (destination: Destination): boolean =>
  Match.value(destination).pipe(
    Match.tag(DestinationKinds.Home, () => true),
    Match.orElse(() => false),
  )

/** The base a destination ends on, none for a crossing or an out. */
export const baseOf = (destination: Destination): Option.Option<Base> =>
  Match.value(destination).pipe(
    Match.tag(DestinationKinds.Reached, ({ base }) => Option.some(base)),
    Match.orElse(() => Option.none()),
  )

/** The destination of a stated outcome, without its other fields. */
export const destinationOf = (outcome: RunnerOutcome): Destination =>
  Match.value(outcome).pipe(
    Match.tag(DestinationKinds.Reached, ({ base }) => reachedAt(base)),
    Match.tag(DestinationKinds.Home, () => crossed),
    Match.tag(DestinationKinds.Out, (out) => outAt(placeOf(out))),
    Match.exhaustive,
  )

/** Whether a stated outcome is an out with `forceRemovedAtOut`. */
export const statesForceRemoved = (outcome: RunnerOutcome): boolean =>
  Match.value(outcome).pipe(
    Match.tag(DestinationKinds.Out, ({ forceRemovedAtOut }) =>
      Option.isSome(forceRemovedAtOut),
    ),
    Match.orElse(() => false),
  )

/**
 * Whether a strikeout's batter became a runner, by where he ended and
 * whether his stated out carries `forceRemovedAtOut` (owner ruling R3,
 * point A): on every destination but an out at first without the flag,
 * which says he did not reach first.
 */
export const becameRunner = (
  destination: Destination,
  forceRemoved: boolean,
): boolean =>
  forceRemoved ||
  !isOut(destination) ||
  destinationRank(destination) !== atFirst

/**
 * The place an out was made. The field is read with `Struct.get`, since
 * the lint reserves the name `at` for the native array method.
 */
const placeOf = (out: { readonly at: PlateBase }): PlateBase =>
  Struct.get(out, "at")
