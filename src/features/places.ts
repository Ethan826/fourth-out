/**
 * The order of the places a runner can be: the batter at the plate, the
 * three bases, and home, and the destinations built from them (design
 * section 7.6). Every comparison of how far a runner went reads these.
 */
import { Match, Option, Order, Record as Rec, Struct } from "effect"
import {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "../domain/bases.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import type { Destination } from "../domain/resolution.ts"
import { memberOrder } from "../domain/vocabulary.ts"

/** The bases in order, first to third. */
export const baseOrder: ReadonlyArray<Base> = Rec.values(Base.enums)

/** The origins in order, the batter first: the order refusals list them. */
export const originOrder: ReadonlyArray<RunnerOrigin> =
  Rec.values(RunnerOrigin.enums)

/** Compare where runners begin, from the batter at the plate to third. */
export const byOrigin = memberOrder(RunnerOrigin)

/** Across the plate. */
export const crossed: Destination = { _tag: DestinationKind.enums.Home }

/** The destination one base ahead of each base: third's is home. */
export const oneBaseAhead: Readonly<Record<Base, Destination>> = {
  [Base.enums.First]: {
    _tag: DestinationKind.enums.Reached,
    base: Base.enums.Second,
  },
  [Base.enums.Second]: {
    _tag: DestinationKind.enums.Reached,
    base: Base.enums.Third,
  },
  [Base.enums.Third]: crossed,
}

/** Safe at a base. */
export const reachedAt = (base: Base): Destination => ({
  _tag: DestinationKind.enums.Reached,
  base,
})

/** Put out at a place. */
export const outAt = (at: PlateBase): Destination => ({
  _tag: DestinationKind.enums.Out,
  at,
})

/** The base or plate where a destination ends. */
const endOf = (destination: Destination): PlateBase =>
  Match.value(destination).pipe(
    Match.tag(DestinationKind.enums.Reached, ({ base }) => base),
    Match.tag(DestinationKind.enums.Home, () => PlateBase.enums.HomePlate),
    Match.tag(DestinationKind.enums.Out, (out) => placeOf(out)),
    Match.exhaustive,
  )

/** Compare destinations by distance, with safe and out equal at each base. */
export const byDistance = Order.mapInput(memberOrder(PlateBase), endOf)

/** Whether a destination is an out. */
export const isOut = (destination: Destination): boolean =>
  Match.value(destination).pipe(
    Match.tag(DestinationKind.enums.Out, () => true),
    Match.orElse(() => false),
  )

/** Whether a destination is a crossing of the plate. */
export const isCrossing = (destination: Destination): boolean =>
  Match.value(destination).pipe(
    Match.tag(DestinationKind.enums.Home, () => true),
    Match.orElse(() => false),
  )

/** The base a destination ends on, none for a crossing or an out. */
export const baseOf = (destination: Destination): Option.Option<Base> =>
  Match.value(destination).pipe(
    Match.tag(DestinationKind.enums.Reached, ({ base }) => Option.some(base)),
    Match.orElse(() => Option.none()),
  )

/** The destination of a stated outcome, without its other fields. */
export const destinationOf = (outcome: RunnerOutcome): Destination =>
  Match.value(outcome).pipe(
    Match.tag(DestinationKind.enums.Reached, ({ base }) => reachedAt(base)),
    Match.tag(DestinationKind.enums.Home, () => crossed),
    Match.tag(DestinationKind.enums.Out, (out) => outAt(placeOf(out))),
    Match.exhaustive,
  )

/** Whether a stated outcome is an out with `forceRemovedAtOut`. */
export const statesForceRemoved = (outcome: RunnerOutcome): boolean =>
  Match.value(outcome).pipe(
    Match.tag(DestinationKind.enums.Out, ({ forceRemovedAtOut }) =>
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
  endOf(destination) !== Base.enums.First

/**
 * The place an out was made. The field is read with `Struct.get`, since
 * the lint reserves the name `at` for the native array method.
 */
const placeOf = (out: { readonly at: PlateBase }): PlateBase =>
  Struct.get(out, "at")
