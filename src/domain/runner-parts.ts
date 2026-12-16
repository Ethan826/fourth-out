/**
 * One part of a runner play (design section 7.4): its kind, the base
 * where Retrosheet's form of the kind has one, and its fielders. A part
 * is also the `cause` of a runner outcome and an `alongside` play of a
 * batter play (design section 7.5; coordinator ruling F2).
 */
import { Schema } from "effect"
import { Base, Bases, PlateBases } from "./bases.ts"
import { FieldingPosition } from "./positions.ts"
import { RunnerPlayKinds } from "./plays.ts"

/** The fielders who handled the ball on the part, in order. */
const fielders = Schema.Array(FieldingPosition)

/**
 * The base a steal or a caught stealing is toward: second, third or home,
 * the `%` of Retrosheet `SB%`, `CS%` and `POCS%` (coordinator ruling 3).
 */
export const StealBase = Schema.Literals([
  Bases.Second,
  Bases.Third,
  PlateBases.HomePlate,
])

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
  toward(RunnerPlayKinds.StolenBase),
  toward(RunnerPlayKinds.CaughtStealing),
  toward(RunnerPlayKinds.PickoffCaughtStealing),
  Schema.TaggedStruct(RunnerPlayKinds.Pickoff, { base: Base, fielders }),
  baseless(RunnerPlayKinds.Balk),
  baseless(RunnerPlayKinds.DefensiveIndifference),
  baseless(RunnerPlayKinds.OtherAdvance),
  baseless(RunnerPlayKinds.PassedBall),
  baseless(RunnerPlayKinds.WildPitch),
])

/** One part of a runner play. */
export type RunnerPlayPart = typeof RunnerPlayPart.Type
