// Where the plain scorer (see ./step-oracle.ts) puts each runner after a
// play, written from design section 7.7, task rulings 2 and 3 and
// coordinator rulings 4, R1 (items 4 to 6) and R3 (item F2), and the
// owner's rulings of 2026-12-19 on a runner left on base by the third
// out (T08a5 rulings 1 and 2), not from src/features. Places are numbers:
// 0 the batter, 1 to 3 the bases, 4 home; an out at a place is its negative.
import { Array as Arr, Predicate } from "effect"
import { Base, DestinationKind, PlateBase } from "../../src/domain/bases.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { RunnerPlayKind } from "../../src/domain/plays.ts"
import type { RunnerPlayPart } from "../../src/domain/runner-parts.ts"
import { atBat, side, type Plain } from "./step-oracle-state.ts"

/**
 * The kind of award: "live" a minimum, "dead" exact, "onBalk" the balk's,
 * "default" an award any stated outcome may replace, or "" for none.
 */
export type AwardKind = "" | "live" | "dead" | "onBalk" | "default"

/**
 * An award: its kind, and a runner's awarded place from his origin and
 * whether he was forced. The batter's is his default.
 */
export interface AwardRule {
  readonly kind: AwardKind
  readonly runner: (origin: number, forced: boolean) => number
}

/** A play's places: index 0 the batter, 1 to 3 the bases' runners. */
export type Places = ReadonlyArray<number | undefined>

/** A place as a number, from a base. */
export const placeOf = (base: string): number =>
  base === Base.enums.First
    ? 1
    : base === Base.enums.Second
      ? 2
      : base === Base.enums.Third
        ? 3
        : 4

/** A stated outcome as a number. */
export const statedPlace = (outcome: RunnerOutcome): number => {
  if (Predicate.isTagged(outcome, DestinationKind.enums.Reached)) {
    return placeOf(outcome.base)
  }
  if (Predicate.isTagged(outcome, DestinationKind.enums.Home)) return 4
  return -placeOf(
    Predicate.isTagged(outcome, DestinationKind.enums.Out)
      ? outcome.at
      : PlateBase.enums.HomePlate,
  )
}

/** What a part says: the runner's base and his place after it, or nothing. */
const partSays = (
  part: RunnerPlayPart,
): readonly [number, number] | undefined => {
  const Kinds = RunnerPlayKind.enums
  if (Predicate.isTagged(part, Kinds.StolenBase)) {
    return [placeOf(part.base) - 1, placeOf(part.base)]
  }
  if (Predicate.isTagged(part, Kinds.CaughtStealing)) {
    return [placeOf(part.base) - 1, -placeOf(part.base)]
  }
  if (Predicate.isTagged(part, Kinds.PickoffCaughtStealing)) {
    return [placeOf(part.base) - 1, -placeOf(part.base)]
  }
  if (Predicate.isTagged(part, Kinds.Pickoff)) {
    return [placeOf(part.base), -placeOf(part.base)]
  }
  return undefined
}

/** Whether a stated outcome charges an error. */
const hasError = (outcome: RunnerOutcome | undefined): boolean =>
  (outcome?.credits ?? []).some(
    (group) =>
      group.throwingError || group.handlers.some((each) => each.madeError),
  )

/** Whether an award allows a claim beside the awarded place. */
const allowed = (
  kind: AwardKind,
  claim: number,
  award: number,
  error: boolean,
): boolean => {
  if (kind === "live") return claim < 0 || claim >= award
  if (kind === "dead") return claim < 0 ? -claim <= award : claim === award
  if (kind === "onBalk") {
    return claim < 0 || claim === award || (error && claim > award)
  }
  return true
}

/** No award: a runner stays. */
export const noAward: AwardRule = { kind: "", runner: (origin) => origin }

/**
 * The places after a play, index 0 the batter (undefined on a runner
 * play) and 1 to 3 the bases' runners (undefined for an empty base), or
 * undefined when the play is refused. On a live-ball walk an unforced
 * runner has no award: any stated place of his stands.
 */
export const placesAfter = (
  state: Plain,
  stated: ReadonlyArray<RunnerOutcome | undefined>,
  parts: ReadonlyArray<RunnerPlayPart>,
  batterDefault: number | undefined,
  rule: AwardRule,
): Places | undefined => {
  const kind = rule.kind
  const occupied = [
    batterDefault !== undefined,
    ...state.bases.map((each) => each !== undefined),
  ]
  const says = parts.map(partSays).filter((each) => each !== undefined)
  const error = stated.some(hasError)
  const places: Array<number | undefined> = []
  for (let origin = 0; origin <= 3; origin += 1) {
    const implied = says.filter(([from]) => from === origin)
    const statedHere = stated[origin]
    if (!occupied[origin]) {
      if (statedHere !== undefined || implied.length > 0) return undefined
      places.push(undefined)
      continue
    }
    if (statedHere === undefined && implied.length > 1) return undefined
    const forced = occupied.slice(0, origin).every(Boolean)
    const award =
      origin === 0 && batterDefault !== undefined
        ? batterDefault
        : rule.runner(origin, forced)
    const checked = kind !== "" && !(kind === "live" && !forced)
    const claim =
      statedHere !== undefined ? statedPlace(statedHere) : implied[0]?.[1]
    if (claim !== undefined && checked) {
      if (!allowed(kind, claim, award, error)) return undefined
    }
    const fallback =
      kind !== "" ? award : origin === 0 ? batterDefault : origin
    places.push(claim ?? fallback)
  }
  return places
}

/**
 * Whether two safe runners end on one base, or one passes another. When
 * the play makes the third out, a base may hold two runners if one of
 * them is a runner on base the play says nothing about, still on his own
 * base (design section 7.7 as amended on 2026-12-19); never three.
 */
const crowded = (
  safe: ReadonlyArray<readonly [number, number]>,
  silent: ReadonlyArray<boolean>,
  thirdOut: boolean,
): boolean => {
  const onBase = (base: number) => safe.filter(([, at]) => at === base)
  const leftThere = (base: number) =>
    onBase(base).some(([origin]) => origin === base && silent[origin])
  const tooMany = (base: number) =>
    onBase(base).length > 2 ||
    (onBase(base).length === 2 && !(thirdOut && leftThere(base)))
  if ([1, 2, 3].some(tooMany)) return true
  return safe.some(([behind, at]) =>
    safe.some(([ahead, there]) => ahead > behind && at > there),
  )
}

/**
 * Whether a play's places break no rule of bases or outs. `stated` holds
 * each origin's stated outcome and `parts` the play's parts, which say
 * who the play is silent about.
 */
export const placesHold = (
  state: Plain,
  places: Places,
  stated: ReadonlyArray<RunnerOutcome | undefined>,
  parts: ReadonlyArray<RunnerPlayPart>,
): boolean => {
  const safe = places.flatMap((each, origin) =>
    each !== undefined && each > 0 ? [[origin, each] as const] : [],
  )
  const named = parts.map(partSays).flatMap((each) =>
    each === undefined ? Arr.empty() : [each[0]])
  const silent = places.map((_, origin) =>
    stated[origin] === undefined && !named.includes(origin))
  const outs = places.filter((each) => each !== undefined && each < 0).length
  const total = state.outs + outs
  return !crowded(safe, silent, total === 3) && total <= 3
}

/**
 * The state after a play's places, each crossing scoring a run only when
 * `counts` says so for its origin. A base two runners end on holds the
 * one who came from elsewhere (the owner's ruling of 2026-12-19).
 */
export const played = (
  state: Plain,
  places: Places,
  counts: ReadonlyArray<boolean>,
): Plain => {
  const safe = places.flatMap((each, origin) =>
    each !== undefined && each > 0 ? [[origin, each] as const] : [],
  )
  const outs =
    state.outs +
    places.filter((each) => each !== undefined && each < 0).length
  const runs = places.filter(
    (each, origin) => each === 4 && counts[origin] === true,
  ).length
  const runnerAt = (origin: number) =>
    origin === 0 ? atBat : state.bases[origin - 1]
  const occupant = (base: number) => {
    const there = safe.filter(([, each]) => each === base)
    const found = there.find(([origin]) => origin !== base) ?? there[0]
    return found === undefined ? undefined : runnerAt(found[0])
  }
  const score: [number, number] = [state.score[0], state.score[1]]
  score[side(state)] += runs
  return {
    ...state,
    outs,
    score,
    bases: [occupant(1), occupant(2), occupant(3)],
  }
}
