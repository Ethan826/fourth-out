/**
 * Bases, the places a runner starts from, and where an outcome sends him
 * (design sections 7.6 and 9). `first`, `second` and `third` are written
 * once, in `Base`, and spread into the two vocabularies that also need
 * them (ruling TR5).
 */
import { Schema } from "effect"

/** The three bases a runner can stand on (design section 9). */
export const Base = Schema.Enum({
  First: "first",
  Second: "second",
  Third: "third",
})

/**
 * The places an out can be made: the three bases, by reference, and home
 * plate (design section 9).
 */
export const PlateBase = Schema.Enum({ ...Base.enums, HomePlate: "homePlate" })

/**
 * Whose outcome a play states: the batter, or the runner who began the
 * play on one of the three bases, by reference (design section 9).
 */
export const RunnerOrigin = Schema.Enum({ Batter: "batter", ...Base.enums })

/**
 * The kinds of destination of design section 7.6: safe at a base, across
 * the plate, or put out.
 */
export const DestinationKind = Schema.Enum({
  Reached: "reached",
  Home: "home",
  Out: "out",
})

/** `first`, `second` or `third`. */
export type Base = typeof Base.Type

/** A base or home plate. */
export type PlateBase = typeof PlateBase.Type

/** The batter, or a base a runner began the play on. */
export type RunnerOrigin = typeof RunnerOrigin.Type

/** `reached`, `home` or `out`. */
export type DestinationKind = typeof DestinationKind.Type
