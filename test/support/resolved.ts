// Compact views of what the step hands back for a play, for tables
// written by hand: each runner's resolved destination as a short code,
// and the third out with its runner and kind.
import { assert } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import type { ThirdOutKind } from "../../src/domain/plays.ts"
import type {
  ResolvedDestination,
  ThirdOut,
} from "../../src/domain/resolution.ts"
import type { Applied } from "../../src/domain/state.ts"
import type { Inconsistency } from "../../src/features/step.ts"

/** The origins, the batter first. */
export const originList: ReadonlyArray<RunnerOrigin> = [
  RunnerOrigin.enums.Batter,
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** A place as a code: "1" to "3" for the bases, "H" for home plate. */
const placeCode = (place: string): string =>
  place === Base.enums.First
    ? "1"
    : place === Base.enums.Second
      ? "2"
      : place === Base.enums.Third
        ? "3"
        : place === PlateBase.enums.HomePlate
          ? "H"
          : "?"

/**
 * A resolved destination as a code: "1" to "3" safe there, "H" a run
 * that counts, "h" a crossing that does not, "X1" to "XH" out there.
 */
export const code = (destination: ResolvedDestination): string => {
  if (Predicate.isTagged(destination, DestinationKind.enums.Reached)) {
    return placeCode(destination.base)
  }
  if (Predicate.isTagged(destination, DestinationKind.enums.Home)) {
    return destination.counted ? "H" : "h"
  }
  const place = Predicate.isTagged(destination, DestinationKind.enums.Out)
    ? destination.at
    : ""
  return `X${placeCode(place)}`
}

/**
 * Each runner's resolved destination as a code, by origin, for the
 * runners the play has: "batter", "first", "second", "third" as keys.
 */
export const codesOf = (applied: Applied): Record<string, string> => {
  const resolution = Option.getOrUndefined(applied.resolution)
  if (resolution === undefined) return assert.fail("no resolution")
  const codes: Record<string, string> = {}
  for (const origin of originList) {
    const outcome = Option.getOrUndefined(resolution.play.outcomes[origin])
    if (outcome !== undefined) codes[origin] = code(outcome.destination)
  }
  return codes
}

/** The order a stated outcome gives, none on a `reached` outcome. */
const orderOfStated = (outcome: RunnerOutcome): Option.Option<number> =>
  "order" in outcome ? outcome.order : Option.none()

/**
 * The orders a resolution keeps (task ruling 9), by origin, for the
 * outcomes that state one: `play` from the play it hands back, and
 * `resolved` from its resolved outcomes.
 */
export const ordersOf = (applied: Applied) => {
  const resolution = Option.getOrUndefined(applied.resolution)
  if (resolution === undefined) return assert.fail("no resolution")
  const runners: Partial<
    Record<RunnerOrigin, Option.Option<RunnerOutcome>>
  > = resolution.play.play.runners
  const play: Record<string, number> = {}
  const resolved: Record<string, number> = {}
  for (const origin of originList) {
    const stated = runners[origin] ?? Option.none()
    const kept = Option.flatMap(
      resolution.play.outcomes[origin],
      (each) => each.stated,
    )
    const given = Option.getOrUndefined(Option.flatMap(stated, orderOfStated))
    const held = Option.getOrUndefined(Option.flatMap(kept, orderOfStated))
    if (given !== undefined) play[origin] = given
    if (held !== undefined) resolved[origin] = held
  }
  return { play, resolved }
}

/** The third out of an applied play's resolution, if any. */
export const thirdOutOf = (applied: Applied): Option.Option<ThirdOut> =>
  Option.flatMap(applied.resolution, (each) => each.thirdOut)

/**
 * The third out as "origin/kind", "-" for a part that is none, or ""
 * when the play makes no third out: the form the plain scorer gives.
 */
export const thirdOutView = (applied: Applied): string =>
  Option.match(thirdOutOf(applied), {
    onNone: () => "",
    onSome: ({ origin, kind }) =>
      `${Option.getOrElse(origin, () => "-")}/` +
      Option.getOrElse(kind, () => "-"),
  })

/** An expected third out: its runner and its kind, each none if absent. */
export const thirdOut = (
  origin?: RunnerOrigin,
  kind?: ThirdOutKind,
): Option.Option<ThirdOut> =>
  Option.some({
    origin: Option.fromNullishOr(origin),
    kind: Option.fromNullishOr(kind),
  })

/** The applied result of a step, or a failure naming the refusal. */
export const success = (
  result: Result.Result<Applied, Inconsistency>,
): Applied =>
  Result.match(result, {
    onSuccess: (each) => each,
    onFailure: (refusal) => assert.fail(`refused: ${JSON.stringify(refusal)}`),
  })
