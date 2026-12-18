/**
 * One part of a runner play (design section 7.4): its kind, the base
 * where Retrosheet's form of the kind has one, and its fielders. A part
 * is also the `cause` of a runner outcome and an `alongside` play of a
 * batter play (design section 7.5; coordinator ruling F2).
 */
import { Match, Option, Schema } from "effect"
import { Base, DestinationKind, PlateBase } from "./bases.ts"
import { FieldingPosition } from "./positions.ts"
import { RunnerPlayKind } from "./plays.ts"
import type { Destination } from "./resolution.ts"

/** The fielders who handled the ball on the part, in order. */
const fielders = Schema.Array(FieldingPosition)

/**
 * The base a steal or a caught stealing is toward: second, third or home,
 * the `%` of Retrosheet `SB%`, `CS%` and `POCS%` (coordinator ruling 3).
 */
export const StealBase = Schema.Enum({
  Second: PlateBase.enums.Second,
  Third: PlateBase.enums.Third,
  HomePlate: PlateBase.enums.HomePlate,
})

/** The destination base of a steal attempt. */
export type StealBase = typeof StealBase.Type

/** A part toward the base of {@link StealBase}. */
const toward = <K extends string>(kind: K) =>
  Schema.TaggedStruct(kind, {
    /**
     * The attempted destination from second through home for a steal, caught
     * stealing or pickoff caught stealing (coordinator ruling 3, Retrosheet).
     */
    base: StealBase,
    /**
     * The fielders who handled the ball on the attempt, in order. Empty if
     * none are supplied.
     */
    fielders
  })

/** A part with no base. */
const baseless = <K extends string>(kind: K) =>
  Schema.TaggedStruct(kind, {
    /**
     * The fielders who handled the ball on a balk, defensive indifference,
     * other advance, passed ball or wild pitch, in order. Empty if none are
     * supplied.
     */
    fielders
  })

/**
 * A runner-play part tagged by kind. Its fields follow Retrosheet's forms for
 * that kind (coordinator ruling 3).
 */
export const RunnerPlayPart = Schema.Union([
  toward(RunnerPlayKind.enums.StolenBase),
  toward(RunnerPlayKind.enums.CaughtStealing),
  toward(RunnerPlayKind.enums.PickoffCaughtStealing),
  Schema.TaggedStruct(RunnerPlayKind.enums.Pickoff, {
    /**
     * The base targeted by the pickoff, first through third (coordinator
     * ruling 3, Retrosheet).
     */
    base: Base,
    /**
     * The fielders who handled the ball on the pickoff, in order. Empty if
     * none are supplied.
     */
    fielders
  }),
  baseless(RunnerPlayKind.enums.Balk),
  baseless(RunnerPlayKind.enums.DefensiveIndifference),
  baseless(RunnerPlayKind.enums.OtherAdvance),
  baseless(RunnerPlayKind.enums.PassedBall),
  baseless(RunnerPlayKind.enums.WildPitch),
])

/** One part of a runner play. */
export type RunnerPlayPart = typeof RunnerPlayPart.Type

/** The starting base and destination implied by a runner-play part. */
export type Implication = readonly [Base, Destination]

/** The base a runner stealing toward `target` began on. */
const startOf: Readonly<Record<StealBase, Base>> = {
  [StealBase.enums.Second]: Base.enums.First,
  [StealBase.enums.Third]: Base.enums.Second,
  [StealBase.enums.HomePlate]: Base.enums.Third,
}

/** The destination of a runner safe at the attempted base. */
const safeAt: Readonly<Record<StealBase, Destination>> = {
  [StealBase.enums.Second]: {
    _tag: DestinationKind.enums.Reached, base: Base.enums.Second,
  },
  [StealBase.enums.Third]: {
    _tag: DestinationKind.enums.Reached, base: Base.enums.Third,
  },
  [StealBase.enums.HomePlate]: { _tag: DestinationKind.enums.Home },
}

/**
 * What one part implies (coordinator ruling R1, item 5). A steal makes the
 * runner one base behind its target safe there or across the plate. A caught
 * stealing or pickoff caught stealing puts that runner out at the target.
 * A pickoff puts the runner out at his starting base. Other parts imply none.
 */
export const implicationOf = (
  part: RunnerPlayPart,
): Option.Option<Implication> =>
  Match.value(part).pipe(
    Match.tag(RunnerPlayKind.enums.StolenBase, ({ base }) =>
      Option.some<Implication>([startOf[base], safeAt[base]]),
    ),
    Match.tag(
      RunnerPlayKind.enums.CaughtStealing,
      RunnerPlayKind.enums.PickoffCaughtStealing,
      ({ base }) => Option.some<Implication>([
        startOf[base], { _tag: DestinationKind.enums.Out, at: base },
      ]),
    ),
    Match.tag(RunnerPlayKind.enums.Pickoff, ({ base }) =>
      Option.some<Implication>([
        base, { _tag: DestinationKind.enums.Out, at: base },
      ]),
    ),
    Match.orElse(() => Option.none()),
  )
