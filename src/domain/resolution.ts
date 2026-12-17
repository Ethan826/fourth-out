/**
 * What the step works out for a play (design section 8.2): every
 * runner's outcome, stated or filled, with each crossing of the plate
 * marked counted or not, and the third out the play makes, if any.
 */
import type { Option } from "effect"
import type {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "./bases.ts"
import type { BatterPlay, RunnerPlay } from "./events.ts"
import type { RunnerOutcome } from "./outcomes.ts"
import type { PlayerId } from "./players.ts"
import type { ThirdOutKind } from "./plays.ts"

/**
 * Where a runner ends a play, with nothing about who stated it (design
 * section 7.6): safe at a base, across the plate, or out at a place. A
 * refusal reports a stated and an awarded destination in this form.
 */
export type Destination =
  | {
      readonly _tag: typeof DestinationKind.enums.Reached;
      /** The base at which the runner finishes safe. */
      readonly base: Base
    }
  | { readonly _tag: typeof DestinationKind.enums.Home }
  | {
      readonly _tag: typeof DestinationKind.enums.Out;
      /** The base or plate at which the runner was put out. */
      readonly at: PlateBase
    }

/**
 * A destination after resolving and scoring the play (design sections 7.6 and
 * 8.2).
 */
export type ResolvedDestination =
  | {
      readonly _tag: typeof DestinationKind.enums.Reached;
      /** The base held after the play, the same one if the runner stayed. */
      readonly base: Base
    }
  | {
      readonly _tag: typeof DestinationKind.enums.Home
      /**
       * Whether the crossing scores after the third-out and walk-off rules.
       */
      readonly counted: boolean
    }
  | {
      readonly _tag: typeof DestinationKind.enums.Out;
      /** The base or plate at which the runner was put out. */
      readonly at: PlateBase
    }

/** One runner's resolved outcome. */
export interface ResolvedOutcome {
  /** The player whose outcome was resolved. */
  readonly runner: PlayerId
  /**
   * Where the runner finishes, with plate crossings marked counted or
   * uncounted.
   */
  readonly destination: ResolvedDestination
  /**
   * The full stated outcome with credits, cause, run mark and RBI mark
   * (coordinator ruling R1, item 5). None for an outcome supplied only by a
   * default, award or runner-play part.
   */
  readonly stated: Option.Option<RunnerOutcome>
}

/**
 * The resolved outcomes of a play, one for each runner the play has: the
 * batter on a batter play, and each runner on base before it. An empty
 * base, and the batter on a runner play, have none. So does the batter
 * on a foul-fly error, which leaves him at the plate with his count and
 * ends no plate appearance (task ruling 1).
 */
export type ResolvedOutcomes = Readonly<
  Record<RunnerOrigin, Option.Option<ResolvedOutcome>>
>

/**
 * A batter or runner play with every runner's outcome resolved (design section
 * 8.2).
 */
export interface ResolvedPlay {
  /** The batter play or runner play as recorded by the scorer. */
  readonly play: typeof BatterPlay.Type | typeof RunnerPlay.Type
  /** The final outcome for each participant, keyed by starting origin. */
  readonly outcomes: ResolvedOutcomes
}

/**
 * The third out a play makes (design sections 7.6 and 8.2 and task ruling 8).
 */
export interface ThirdOut {
  /**
   * The starting origin of the runner ordered last among outs, or of the
   * only runner out if no order was given. None when multiple outs are
   * unordered.
   */
  readonly origin: Option.Option<RunnerOrigin>
  /**
   * The scoring kind of the third out. None when the play gives no order and
   * possible orders yield different kinds.
   */
  readonly kind: Option.Option<ThirdOutKind>
}

/**
 * What the step computes once for a play and returns with the next state
 * (design section 8.2).
 */
export interface Resolution {
  /** The original play with every runner outcome resolved. */
  readonly play: ResolvedPlay
  /** The play's third out, or none if the play made no third out. */
  readonly thirdOut: Option.Option<ThirdOut>
}
