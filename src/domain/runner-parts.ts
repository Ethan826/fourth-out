/**
 * One part of a runner play (design section 7.4): its kind, the base
 * where Retrosheet's form of the kind has one, and its fielders. A part
 * is also the `cause` of a runner outcome and an `alongside` play of a
 * batter play (design section 7.5; coordinator ruling F2).
 */
import { Schema } from "effect"
import { Base, PlateBase } from "./bases.ts"
import { FieldingPosition } from "./positions.ts"
import { RunnerPlayKind } from "./plays.ts"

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
  Schema.TaggedStruct(kind, { base: StealBase, fielders })

/** A part with no base. */
const baseless = <K extends string>(kind: K) =>
  Schema.TaggedStruct(kind, { fielders })

/**
 * A runner play's part, a union tagged by kind. A stolen base, a caught
 * stealing and a pickoff caught stealing have a base, second to home; a
 * pickoff has a base, first to third; a balk, defensive indifference,
 * other advance, passed ball and wild pitch have none (coordinator
 * ruling 3, from Retrosheet's forms of each kind).
 */
export const RunnerPlayPart = Schema.Union([
  toward(RunnerPlayKind.enums.StolenBase),
  toward(RunnerPlayKind.enums.CaughtStealing),
  toward(RunnerPlayKind.enums.PickoffCaughtStealing),
  Schema.TaggedStruct(RunnerPlayKind.enums.Pickoff, { base: Base, fielders }),
  baseless(RunnerPlayKind.enums.Balk),
  baseless(RunnerPlayKind.enums.DefensiveIndifference),
  baseless(RunnerPlayKind.enums.OtherAdvance),
  baseless(RunnerPlayKind.enums.PassedBall),
  baseless(RunnerPlayKind.enums.WildPitch),
])

/** One part of a runner play. */
export type RunnerPlayPart = typeof RunnerPlayPart.Type
