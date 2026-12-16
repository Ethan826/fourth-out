/**
 * Bases, the places a runner starts from, and where an outcome sends him
 * (design sections 7.6 and 9). `first`, `second` and `third` are written
 * once, in `Bases`, and spread into the two vocabularies that also need
 * them (ruling TR5).
 */
import { Record as Rec, Schema } from "effect"

/** The three bases a runner can stand on (design section 9). */
export const Bases = {
  First: "first",
  Second: "second",
  Third: "third",
} as const

/**
 * The places an out can be made: the three bases, by reference, and home
 * plate (design section 9).
 */
export const PlateBases = { ...Bases, HomePlate: "homePlate" } as const

/**
 * Whose outcome a play states: the batter, or the runner who began the
 * play on one of the three bases, by reference (design section 9).
 */
export const RunnerOrigins = { Batter: "batter", ...Bases } as const

/**
 * The kinds of destination of design section 7.6: safe at a base, across
 * the plate, or put out.
 */
export const DestinationKinds = {
  Reached: "reached",
  Home: "home",
  Out: "out",
} as const

/** The schema of a base, from {@link Bases}. */
export const Base = Schema.Literals(Rec.values(Bases))

/** `first`, `second` or `third`. */
export type Base = typeof Base.Type

/** The schema of a place an out is made, from {@link PlateBases}. */
export const PlateBase = Schema.Literals(Rec.values(PlateBases))

/** A base or home plate. */
export type PlateBase = typeof PlateBase.Type

/** The schema of a runner's origin, from {@link RunnerOrigins}. */
export const RunnerOrigin = Schema.Literals(Rec.values(RunnerOrigins))

/** The batter, or a base a runner began the play on. */
export type RunnerOrigin = typeof RunnerOrigin.Type

/** The schema of a destination kind, from {@link DestinationKinds}. */
export const DestinationKind = Schema.Literals(Rec.values(DestinationKinds))

/** `reached`, `home` or `out`. */
export type DestinationKind = typeof DestinationKind.Type
