// Where the plain scorer (see ./step-oracle.ts) puts each runner after a
// play, written from design section 7.7 and coordinator rulings 4, R1
// (items 4 to 6) and R3 (item F2), not from src/features. Places are
// numbers: 0 the batter, 1 to 3 the bases, 4 home; an out at a place is
// its negative.
import { Option, Predicate } from "effect"
import { Bases, DestinationKinds, PlateBases } from "../../src/domain/bases.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { RunnerPlayKinds } from "../../src/domain/plays.ts"
import type { RunnerPlayPart } from "../../src/domain/runner-parts.ts"
import { atBat, side, type Plain } from "./step-oracle-state.ts"

/** The kind of award: "live", "dead", "onBalk", or "" for none. */
export type AwardKind = "" | "live" | "dead" | "onBalk"

/** A play's places: index 0 the batter, 1 to 3 the bases' runners. */
type Places = ReadonlyArray<number | undefined>

/** A place as a number, from a base. */
export const placeOf = (base: string): number =>
  base === Bases.First
    ? 1
    : base === Bases.Second
      ? 2
      : base === Bases.Third
        ? 3
        : 4

/** Whether a stated outcome states an order or a removed force. */
export const ordered = (outcome: RunnerOutcome | undefined): boolean =>
  outcome !== undefined &&
  (("order" in outcome && Option.isSome(outcome.order)) ||
    ("forceRemovedAtOut" in outcome &&
      Option.isSome(outcome.forceRemovedAtOut)))

/** A stated outcome as a number. */
const statedPlace = (outcome: RunnerOutcome): number => {
  if (Predicate.isTagged(outcome, DestinationKinds.Reached)) {
    return placeOf(outcome.base)
  }
  if (Predicate.isTagged(outcome, DestinationKinds.Home)) return 4
  return -placeOf(
    Predicate.isTagged(outcome, DestinationKinds.Out)
      ? outcome.at
      : PlateBases.HomePlate,
  )
}

/** What a part says: the runner's base and his place after it, or nothing. */
const partSays = (
  part: RunnerPlayPart,
): readonly [number, number] | undefined => {
  const Kinds = RunnerPlayKinds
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
  kind: AwardKind,
): Places | undefined => {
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
    const award = kind === "onBalk" || forced ? origin + 1 : origin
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

/** Whether two safe runners end on one base, or one passes another. */
const crowded = (
  safe: ReadonlyArray<readonly [number, number]>,
): boolean => {
  const onBases = safe.filter(([, at]) => at < 4).map(([, at]) => at)
  if (new Set(onBases).size !== onBases.length) return true
  return safe.some(([behind, at]) =>
    safe.some(([ahead, there]) => ahead > behind && at > there),
  )
}

/** The state after a play's places, or undefined when they break a rule. */
export const played = (state: Plain, places: Places): Plain | undefined => {
  const safe = places.flatMap((each, origin) =>
    each !== undefined && each > 0 ? [[origin, each] as const] : [],
  )
  if (crowded(safe)) return undefined
  const outs =
    state.outs +
    places.filter((each) => each !== undefined && each < 0).length
  const runs = places.filter((each) => each === 4).length
  if (outs > 3 || (outs === 3 && runs > 0)) return undefined
  const runnerAt = (origin: number) =>
    origin === 0 ? atBat : state.bases[origin - 1]
  const occupant = (base: number) => {
    const found = safe.find(([, each]) => each === base)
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
