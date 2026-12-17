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
  | { readonly _tag: typeof DestinationKind.enums.Reached; readonly base: Base }
  | { readonly _tag: typeof DestinationKind.enums.Home }
  | { readonly _tag: typeof DestinationKind.enums.Out; readonly at: PlateBase }

/**
 * A resolved destination: a {@link Destination} whose crossing of the
 * plate is marked counted or not (design sections 7.6 and 8.2). A runner
 * who stays is `reached` at the base he began on.
 */
export type ResolvedDestination =
  | { readonly _tag: typeof DestinationKind.enums.Reached; readonly base: Base }
  | {
      readonly _tag: typeof DestinationKind.enums.Home
      readonly counted: boolean
    }
  | { readonly _tag: typeof DestinationKind.enums.Out; readonly at: PlateBase }

/**
 * One runner's resolved outcome: the runner, where he ends, and the
 * outcome the play stated for him, if it stated one, kept whole with its
 * credits, cause, run mark and RBI mark (coordinator ruling R1, item 5).
 * A default, an award and an outcome implied by a part state nothing.
 */
export interface ResolvedOutcome {
  readonly runner: PlayerId
  readonly destination: ResolvedDestination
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
 * A batter play or a runner play with every runner's outcome resolved
 * (design section 8.2): the play as stated, and its resolved outcomes.
 */
export interface ResolvedPlay {
  readonly play: typeof BatterPlay.Type | typeof RunnerPlay.Type
  readonly outcomes: ResolvedOutcomes
}

/**
 * The third out a play makes (design sections 7.6 and 8.2; task ruling
 * 8). `origin` is its runner: the out ordered last when the play states
 * an order, the only out when the play has one, and none otherwise.
 * `kind` is a value of `ThirdOutKind`, none when the play states no
 * order and the orders its outs could have give different kinds.
 */
export interface ThirdOut {
  readonly origin: Option.Option<RunnerOrigin>
  readonly kind: Option.Option<ThirdOutKind>
}

/**
 * What the step works out for a play, computed once and handed back with
 * the next state (design section 8.2): the resolved play, and its third
 * out, none when the play makes no third out.
 */
export interface Resolution {
  readonly play: ResolvedPlay
  readonly thirdOut: Option.Option<ThirdOut>
}
