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
  Bases,
  PlateBases,
  RunnerOrigins,
  type Base,
  type RunnerOrigin,
} from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type {
  BatterPlayOutcomes,
  RunnerOutcome,
  RunnerPlayOutcomes,
} from "../domain/outcomes.ts"
import { RunnerPlayKinds } from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"
import type { RunnerPlayPart, StealBase } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import { ConflictingRunnerParts, RunnerNotOnBase } from "./inconsistencies.ts"
import {
  baseOrder,
  crossed,
  destinationOf,
  outAt,
  reachedAt,
} from "./places.ts"

/** A base a steal, or a caught stealing, is toward. */
type StealTarget = typeof StealBase.Type

/**
 * The outcomes a play states, one per origin, none for a runner it does
 * not name. A runner play has none for the batter.
 */
export type StatedOutcomes = Readonly<
  Record<RunnerOrigin, Option.Option<RunnerOutcome>>
>

/** What a part implies: the base the runner began on, and his destination. */
type Implication = readonly [Base, Destination]

/**
 * One runner's claim: his destination, and the outcome the play stated
 * for him, none when a part implied it.
 */
export interface Claim {
  readonly destination: Destination
  readonly stated: Option.Option<RunnerOutcome>
}

/** Each runner's claim; none for one the play neither states nor implies. */
export type Claims = Readonly<Record<RunnerOrigin, Option.Option<Claim>>>

/** The base a runner stealing toward `target` began on. */
const startOf: Readonly<Record<StealTarget, Base>> = {
  [Bases.Second]: Bases.First,
  [Bases.Third]: Bases.Second,
  [PlateBases.HomePlate]: Bases.Third,
}

/** The destination of a runner safe at `target`. */
const safeAt: Readonly<Record<StealTarget, Destination>> = {
  [Bases.Second]: reachedAt(Bases.Second),
  [Bases.Third]: reachedAt(Bases.Third),
  [PlateBases.HomePlate]: crossed,
}

/**
 * A runner play's stated outcomes, read from its three declared fields;
 * the batter has none (coordinator ruling R3, item F3).
 */
export const runnerPlayStated = (
  runners: RunnerPlayOutcomes,
): StatedOutcomes => ({
  [RunnerOrigins.Batter]: Option.none(),
  [Bases.First]: runners[Bases.First],
  [Bases.Second]: runners[Bases.Second],
  [Bases.Third]: runners[Bases.Third],
})

/**
 * A batter play's stated outcomes, read from its four declared fields
 * (coordinator ruling R3, item F3).
 */
export const batterPlayStated = (
  runners: BatterPlayOutcomes,
): StatedOutcomes => ({
  ...runnerPlayStated(runners),
  [RunnerOrigins.Batter]: runners[RunnerOrigins.Batter],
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
    Match.tag(RunnerPlayKinds.StolenBase, ({ base }) =>
      Option.some([startOf[base], safeAt[base]] as const),
    ),
    Match.tag(RunnerPlayKinds.CaughtStealing, ({ base }) =>
      Option.some([startOf[base], outAt(base)] as const),
    ),
    Match.tag(RunnerPlayKinds.PickoffCaughtStealing, ({ base }) =>
      Option.some([startOf[base], outAt(base)] as const),
    ),
    Match.tag(RunnerPlayKinds.Pickoff, ({ base }) =>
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
    [RunnerOrigins.Batter]: Option.map(
      stated[RunnerOrigins.Batter],
      statedClaim,
    ),
    [Bases.First]: onBase(Bases.First),
    [Bases.Second]: onBase(Bases.Second),
    [Bases.Third]: onBase(Bases.Third),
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
