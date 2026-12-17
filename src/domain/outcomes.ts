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

/**
 * One fielder who handled the ball for an out or an error, and whether he
 * made an error, Retrosheet `E` (design section 7.5).
 */
export const Handler = Schema.Struct({
  position: FieldingPosition,
  madeError: Schema.Boolean,
})

/**
 * One group of credits, a Retrosheet parenthesis such as `(52)` or
 * `(E5/TH)`: its handlers in order, the last the putout, and whether a
 * throwing error was charged (design section 7.5; coordinator ruling F2).
 */
export const CreditGroup = Schema.Struct({
  handlers: Schema.NonEmptyArray(Handler),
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

/**
 * A runner's stated outcome, a union tagged by destination (design
 * section 7.6). `reached` names a base; `home` may carry an order, a run
 * mark and an RBI mark; `out` names where, and may carry an order and
 * `forceRemovedAtOut`, true or absent (coordinator ruling F3).
 */
export const RunnerOutcome = Schema.Union([
  Schema.TaggedStruct(DestinationKind.enums.Reached, {
    base: Base,
    ...everyOutcome,
  }),
  Schema.TaggedStruct(DestinationKind.enums.Home, {
    ...everyOutcome,
    order: Schema.OptionFromOptionalKey(PlayOrder),
    runMark: Schema.OptionFromOptionalKey(RunMark),
    rbi: Schema.OptionFromOptionalKey(RbiMark),
  }),
  Schema.TaggedStruct(DestinationKind.enums.Out, {
    at: PlateBase,
    ...everyOutcome,
    order: Schema.OptionFromOptionalKey(PlayOrder),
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
 * A runner play's stated outcomes, keyed by the base each runner began
 * on, so a runner has at most one; only a batter play has the batter's
 * (coordinator rulings 3 and F3).
 */
export const RunnerPlayOutcomes = Schema.Struct({
  [Base.enums.First]: stated,
  [Base.enums.Second]: stated,
  [Base.enums.Third]: stated,
})

/** A runner play's stated outcomes. */
export type RunnerPlayOutcomes = typeof RunnerPlayOutcomes.Type

/**
 * A batter play's stated outcomes: the batter's and each runner's, at most
 * one each (design section 7.5, `runners`).
 */
export const BatterPlayOutcomes = Schema.Struct({
  [RunnerOrigin.enums.Batter]: stated,
  ...RunnerPlayOutcomes.fields,
})

/** A batter play's stated outcomes. */
export type BatterPlayOutcomes = typeof BatterPlayOutcomes.Type
