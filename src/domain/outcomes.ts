/**
 * The outcome a play states for one runner (design sections 7.5 and 7.6),
 * and the outcomes of a play, at most one per runner (coordinator ruling
 * 3). Only stated outcomes are stored; defaults are filled on replay
 * (design section 7.7).
 */
import { Schema } from "effect"
import {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "./bases.ts"
import { RbiMark, RunMark } from "./plays.ts"
import { FieldingPosition } from "./positions.ts"
import { RunnerPlayPart } from "./runner-parts.ts"

/**
 * The one form of a stated `forceRemovedAtOut`: true. Absence means the
 * force had not been removed, so false has no form of its own
 * (coordinator ruling F3).
 */
const forceRemoved = true

/** One fielder credited on an out or error. */
export const Handler = Schema.Struct({
  /** The position of a fielder who handled the ball for the out or error. */
  position: FieldingPosition,
  /**
   * Whether that fielder was charged with an error, Retrosheet `E` (design
   * section 7.5).
   */
  madeError: Schema.Boolean,
})

/** One group of fielding credits, such as Retrosheet `(52)` or `(E5/TH)`. */
export const CreditGroup = Schema.Struct({
  /**
   * The fielders who handled the ball, in order. On an out credited to the
   * group, the last handler makes the putout (design section 7.5 and
   * coordinator ruling F2).
   */
  handlers: Schema.NonEmptyArray(Handler),
  /**
   * Whether the group records a throwing error, as in Retrosheet `(E5/TH)`
   * (design section 7.5 and coordinator ruling F2).
   */
  throwingError: Schema.Boolean,
})

/**
 * An outcome's place in the play's sequence of outs and crossings of the
 * plate: a whole number from 1 (design section 7.6; ruling 3). The brand
 * holds the bound in the type: only a decoder or `PlayOrder.makeOption`
 * makes one (review mxq6fkan-how1ag, F2).
 */
export const PlayOrder = Schema.Int.check(Schema.isGreaterThan(0)).pipe(
  Schema.brand("PlayOrder"),
)

/** The fields every outcome has: its credit groups in order, and a cause. */
const everyOutcome = {
  credits: Schema.Array(CreditGroup),
  cause: Schema.OptionFromOptionalKey(RunnerPlayPart),
}

/** A runner's stated outcome tagged by destination (design section 7.6). */
export const RunnerOutcome = Schema.Union([
  Schema.TaggedStruct(DestinationKind.enums.Reached, {
    /** The base the runner reached safely. */
    base: Base,
    ...everyOutcome,
  }),
  Schema.TaggedStruct(DestinationKind.enums.Home, {
    ...everyOutcome,
    /**
     * The one-based order of the crossing among the play's outs and crossings,
     * or none if unstated.
     */
    order: Schema.OptionFromOptionalKey(PlayOrder),
    /**
     * The scorer's unearned or team-unearned run mark, or none if unstated.
     */
    runMark: Schema.OptionFromOptionalKey(RunMark),
    /** The scorer's explicit RBI credit or denial, or none if unstated. */
    rbi: Schema.OptionFromOptionalKey(RbiMark),
  }),
  Schema.TaggedStruct(DestinationKind.enums.Out, {
    /** The base or plate where the runner was put out. */
    at: PlateBase,
    ...everyOutcome,
    /**
     * The one-based order of the out among the play's outs and crossings, or
     * none if unstated.
     */
    order: Schema.OptionFromOptionalKey(PlayOrder),
    /**
     * True when the scorer marks a force removed at the out. On a strikeout
     * at first it indicates the batter became a runner (owner ruling R3,
     * point A). None leaves the flag unset (coordinator ruling F3).
     */
    forceRemovedAtOut: Schema.OptionFromOptionalKey(
      Schema.Literal(forceRemoved),
    ),
  }),
])

/** One runner's stated outcome. */
export type RunnerOutcome = typeof RunnerOutcome.Type

/** A runner's outcome, if the play states one. */
const stated = Schema.OptionFromOptionalKey(RunnerOutcome)

/**
 * A runner play's stated outcomes, with at most one per starting base and no
 * batter outcome (coordinator rulings 3 and F3).
 */
export const RunnerPlayOutcomes = Schema.Struct({
  /**
   * The stated outcome of the runner who began on first, or none if unstated.
   */
  [Base.enums.First]: stated,
  /**
   * The stated outcome of the runner who began on second, or none if unstated.
   */
  [Base.enums.Second]: stated,
  /**
   * The stated outcome of the runner who began on third, or none if unstated.
   */
  [Base.enums.Third]: stated,
})

/** A runner play's stated outcomes. */
export type RunnerPlayOutcomes = typeof RunnerPlayOutcomes.Type

/**
 * A batter play's stated outcomes, with at most one per starting origin
 * (design section 7.5, runners).
 */
export const BatterPlayOutcomes = Schema.Struct({
  /** The batter's stated outcome, or none if unstated. */
  [RunnerOrigin.enums.Batter]: stated,
  ...RunnerPlayOutcomes.fields,
})

/** A batter play's stated outcomes. */
export type BatterPlayOutcomes = typeof BatterPlayOutcomes.Type
