// The plain scorer's batter defaults and awards (see ./step-oracle.ts),
// written from design section 7.7 and task rulings 1 to 3, not from
// src/features. Places are numbers as in ./step-oracle-places.ts.
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { noAward, type AwardRule } from "./step-oracle-places.ts"
import type { Plain } from "./step-oracle-state.ts"

const R = BatterResult.enums

/** The batter's default place: none on a foul-fly error. */
export const batterDefault = (result: string): number | undefined => {
  if (result === R.FieldedOut || result === R.Strikeout) return -1
  if (result === R.Double || result === R.GroundRuleDouble) return 2
  if (result === R.Triple) return 3
  if (result === R.HomeRun) return 4
  if (result === R.FoulFlyError) return undefined
  return 1
}

/** A forced runner one base on, an unforced one where he is. */
const forcedOn = (origin: number, forced: boolean) =>
  forced ? origin + 1 : origin

/** The results that award the batter first with a dead ball. */
const awardedFirst: ReadonlyArray<string> = [
  R.HitByPitch,
  R.CatchersInterference,
  R.IntentionalWalkSignaled,
]

/**
 * The base held at the pitch by the runner now at `origin`: with a ball
 * in play, where the last pitch found him; otherwise, or if it found
 * him nowhere, `origin` (OBR rule 5.06(b)(4)(F); coordinator ruling R6,
 * F1).
 */
export const heldAtPitch =
  (state: Plain) =>
  (origin: number): number => {
    const runner = state.bases[origin - 1]
    if (state.ended !== "batted" || runner === undefined) return origin
    const found = state.atPitch.indexOf(runner)
    return found === -1 ? origin : found + 1
  }

/**
 * The award of a result, given its marks and the base each runner held
 * at the pitch: a walk's is a minimum; a dead ball's is exact unless an
 * interference or obstruction mark makes it a default; an inside-the-park
 * home run's is a default. A ground-rule double's runner goes two bases
 * from where he was at the pitch, and keeps at least his own base.
 */
export const awardOf = (
  result: string,
  marks: ReadonlyArray<string>,
  atPitch: (origin: number) => number,
): AwardRule => {
  const placed =
    marks.includes(PlayMark.enums.Interference) ||
    marks.includes(PlayMark.enums.Obstruction)
  const dead = placed ? "default" : "dead"
  if (result === R.Walk || result === R.IntentionalWalk) {
    return { kind: "live", runner: forcedOn }
  }
  if (awardedFirst.includes(result)) return { kind: dead, runner: forcedOn }
  if (result === R.GroundRuleDouble) {
    const twoOn = (origin: number) =>
      Math.max(Math.min(atPitch(origin) + 2, 4), origin)
    return { kind: dead, runner: twoOn }
  }
  if (result === R.HomeRun) {
    const inPark = marks.includes(PlayMark.enums.InsideTheParkHomeRun)
    return { kind: inPark ? "default" : dead, runner: () => 4 }
  }
  return noAward
}
