/**
 * What a play says about each runner before awards and defaults: the
 * outcomes it states, and the outcomes its runner-play parts imply
 * (coordinator ruling R1, item 5). A stated outcome wins over an implied
 * one. Each runner the play names must be on base. A play's outcomes are
 * read by the declared origins only, never by enumerating the record's
 * keys, so an undeclared key is ignored (coordinator ruling R3, item F3).
 */
import { Array as Arr, Match, Option, pipe } from "effect"
import {
  Base,
  RunnerOrigin,
} from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type {
  BatterPlayOutcomes,
  RunnerOutcome,
  RunnerPlayOutcomes,
} from "../domain/outcomes.ts"
import { RunnerPlayKind } from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"
import { StealBase, type RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import { ConflictingRunnerParts, RunnerNotOnBase } from "./inconsistencies.ts"
import {
  baseOrder,
  crossed,
  destinationOf,
  outAt,
  reachedAt,
} from "./places.ts"

/**
 * The outcomes a play states, one per origin, none for a runner it does
 * not name. A runner play has none for the batter.
 */
export type StatedOutcomes = Readonly<
  Record<RunnerOrigin, Option.Option<RunnerOutcome>>
>

/** What a part implies: the base the runner began on, and his destination. */
type Implication = readonly [Base, Destination]

/** One runner's claim before awards and defaults. */
export interface Claim {
  /**
   * The destination stated for the runner or implied by a runner-play part.
   */
  readonly destination: Destination
  /**
   * The full outcome supplied by the scorer, or none for an implied
   * destination.
   */
  readonly stated: Option.Option<RunnerOutcome>
}

/** Each runner's claim; none for one the play neither states nor implies. */
export type Claims = Readonly<Record<RunnerOrigin, Option.Option<Claim>>>

/** The base a runner stealing toward `target` began on. */
const startOf: Readonly<Record<StealBase, Base>> = {
  [StealBase.enums.Second]: Base.enums.First,
  [StealBase.enums.Third]: Base.enums.Second,
  [StealBase.enums.HomePlate]: Base.enums.Third,
}

/** The destination of a runner safe at `target`. */
const safeAt: Readonly<Record<StealBase, Destination>> = {
  [StealBase.enums.Second]: reachedAt(Base.enums.Second),
  [StealBase.enums.Third]: reachedAt(Base.enums.Third),
  [StealBase.enums.HomePlate]: crossed,
}

/**
 * A runner play's stated outcomes, read from its three declared fields;
 * the batter has none (coordinator ruling R3, item F3).
 */
export const runnerPlayStated = (
  runners: RunnerPlayOutcomes,
): StatedOutcomes => ({
  [RunnerOrigin.enums.Batter]: Option.none(),
  [Base.enums.First]: runners[Base.enums.First],
  [Base.enums.Second]: runners[Base.enums.Second],
  [Base.enums.Third]: runners[Base.enums.Third],
})

/**
 * A batter play's stated outcomes, read from its four declared fields
 * (coordinator ruling R3, item F3).
 */
export const batterPlayStated = (
  runners: BatterPlayOutcomes,
): StatedOutcomes => ({
  ...runnerPlayStated(runners),
  [RunnerOrigin.enums.Batter]: runners[RunnerOrigin.enums.Batter],
})

/**
 * What one part implies (coordinator ruling R1, item 5). A stolen base:
 * the runner on the base before `base` is safe at it, or scores. A caught
 * stealing and a pickoff caught stealing: that runner is out at `base`.
 * A pickoff: the runner on `base` is out there. Every other part implies
 * nothing; a balk's award is in `awards.ts`.
 */
export const implicationOf = (
  part: RunnerPlayPart,
): Option.Option<Implication> =>
  Match.value(part).pipe(
    Match.tag(RunnerPlayKind.enums.StolenBase, ({ base }) =>
      Option.some([startOf[base], safeAt[base]] as const),
    ),
    Match.tag(RunnerPlayKind.enums.CaughtStealing, ({ base }) =>
      Option.some([startOf[base], outAt(base)] as const),
    ),
    Match.tag(RunnerPlayKind.enums.PickoffCaughtStealing, ({ base }) =>
      Option.some([startOf[base], outAt(base)] as const),
    ),
    Match.tag(RunnerPlayKind.enums.Pickoff, ({ base }) =>
      Option.some([base, outAt(base)] as const),
    ),
    Match.orElse(() => Option.none()),
  )

/**
 * The first base a play names, by a stated outcome or a part, that has
 * no runner (design section 8.6; coordinator ruling R1, item 5).
 */
export const emptyBaseNamed = (
  state: GameState,
  ref: EventRef,
  stated: StatedOutcomes,
  parts: ReadonlyArray<RunnerPlayPart>,
): Option.Option<RunnerNotOnBase> => {
  const isNamed = (base: Base) =>
    Option.isSome(stated[base]) ||
    Arr.isReadonlyArrayNonEmpty(implicationsFor(parts)(base))
  const isEmptyAndNamed = (base: Base) =>
    Option.isNone(state.bases[base]) && isNamed(base)
  return pipe(
    Arr.findFirst(baseOrder, isEmptyAndNamed),
    Option.map((origin) => new RunnerNotOnBase({ event: ref, origin })),
  )
}

/**
 * The first runner two parts imply with no outcome stated for him
 * (coordinator ruling R1, item 5).
 */
export const conflictingParts = (
  ref: EventRef,
  stated: StatedOutcomes,
  parts: ReadonlyArray<RunnerPlayPart>,
): Option.Option<ConflictingRunnerParts> => {
  const isConflicted = (base: Base) =>
    Option.isNone(stated[base]) &&
    Arr.length(implicationsFor(parts)(base)) > 1
  return pipe(
    Arr.findFirst(baseOrder, isConflicted),
    Option.map((origin) => new ConflictingRunnerParts({ event: ref, origin })),
  )
}

/**
 * Each runner's claim: his stated outcome, or else the one a part
 * implies (coordinator ruling R1, item 5). It reads only the first
 * implication, since `conflictingParts` refuses a second one, and each
 * origin by name (coordinator ruling R3, item F3).
 */
export const claimsOf = (
  stated: StatedOutcomes,
  parts: ReadonlyArray<RunnerPlayPart>,
): Claims => {
  const impliedFor = (base: Base) =>
    Option.map(Arr.head(implicationsFor(parts)(base)), impliedClaim)
  const onBase = (base: Base) =>
    Option.orElse(Option.map(stated[base], statedClaim), () =>
      impliedFor(base),
    )
  return {
    [RunnerOrigin.enums.Batter]: Option.map(
      stated[RunnerOrigin.enums.Batter],
      statedClaim,
    ),
    [Base.enums.First]: onBase(Base.enums.First),
    [Base.enums.Second]: onBase(Base.enums.Second),
    [Base.enums.Third]: onBase(Base.enums.Third),
  }
}

/** The implications of some parts, in order. */
const implicationsOf = (
  parts: ReadonlyArray<RunnerPlayPart>,
): ReadonlyArray<Implication> => Arr.getSomes(Arr.map(parts, implicationOf))

/** The implications of one base. */
const implicationsFor =
  (parts: ReadonlyArray<RunnerPlayPart>) =>
  (base: Base): ReadonlyArray<Implication> =>
    Arr.filter(implicationsOf(parts), ([origin]) => origin === base)

/** A stated outcome as a claim. */
const statedClaim = (outcome: RunnerOutcome): Claim => ({
  destination: destinationOf(outcome),
  stated: Option.some(outcome),
})

/** An implication as a claim, with nothing stated. */
const impliedClaim = ([, destination]: Implication): Claim => ({
  destination,
  stated: Option.none(),
})
