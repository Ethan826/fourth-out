/**
 * The award of each batter result, and the batter's default destination
 * (design section 7.7; task rulings 2 and 3). A home run out of the park,
 * a ground-rule double, a hit by pitch, catcher's interference and a
 * signaled intentional walk are dead-ball awards, exact; a walk and a
 * pitched intentional walk are live-ball awards, a minimum; an
 * inside-the-park home run is not an award, and gives each unstated
 * runner `home` as a default only.
 */
import { Array as Arr, HashSet, Match, Option, Record as Rec } from "effect"
import { Bases, type Base } from "../domain/bases.ts"
import { PendingResults } from "../domain/pitch.ts"
import {
  BatterResults,
  PlayMarks,
  type BatterResult,
  type PlayMark,
} from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"
import type { GameState, PlateAppearanceState } from "../domain/state.ts"
import {
  deadBallAllows,
  deadBallAward,
  liveBallWalk,
  runnersAwarded,
  type Award,
} from "./awards.ts"
import {
  baseOrder,
  crossed,
  destinationRank,
  outAt,
  reachedAt,
} from "./places.ts"

/** The destination two bases ahead of each base (OBR rule 5.06(b)(4)(F)). */
const twoBasesAhead: Readonly<Record<Base, Destination>> = {
  [Bases.First]: reachedAt(Bases.Third),
  [Bases.Second]: crossed,
  [Bases.Third]: crossed,
}

/**
 * The batter's default destination (design section 7.7): out at first
 * on an out in the field and a strikeout (coordinator ruling 6); second
 * on a double and a ground-rule double; third on a triple; home on a
 * home run; first on every other result. A foul-fly error has none: the
 * batter stays at the plate (task ruling 1).
 */
export const batterDefault = (
  result: BatterResult,
): Option.Option<Destination> =>
  Match.value(result).pipe(
    Match.whenOr(BatterResults.FieldedOut, BatterResults.Strikeout, () =>
      Option.some(outAt(Bases.First)),
    ),
    Match.whenOr(BatterResults.Double, BatterResults.GroundRuleDouble, () =>
      Option.some(reachedAt(Bases.Second)),
    ),
    Match.when(BatterResults.Triple, () =>
      Option.some(reachedAt(Bases.Third)),
    ),
    Match.when(BatterResults.HomeRun, () => Option.some(crossed)),
    Match.when(BatterResults.FoulFlyError, () => Option.none()),
    Match.orElse(() => Option.some(reachedAt(Bases.First))),
  )

/**
 * The award of a batter result (design section 7.7). A dead-ball award
 * is exact unless the play's marks include `interference` or
 * `obstruction`, when the umpire placed the runners (OBR rules 6.01(e)
 * and 6.01(h)) and the award is only the default (task ruling 2). The
 * marks leave a live-ball walk's minimum as it is (coordinator ruling
 * R1, item 4). The other results award nothing.
 */
export const awardOfResult = (
  state: GameState,
  result: BatterResult,
  marks: HashSet.HashSet<PlayMark>,
): Option.Option<Award> => {
  const deadBall = (award: Award) =>
    Option.some(placedByUmpire(marks) ? asDefault(award) : award)
  return Match.value(result).pipe(
    Match.whenOr(BatterResults.Walk, BatterResults.IntentionalWalk, () =>
      Option.some(liveBallWalk(state)),
    ),
    Match.whenOr(
      BatterResults.HitByPitch,
      BatterResults.CatchersInterference,
      BatterResults.IntentionalWalkSignaled,
      () => deadBall(deadBallAward(state)),
    ),
    Match.when(BatterResults.GroundRuleDouble, () =>
      deadBall(groundRuleDouble(state)),
    ),
    Match.when(BatterResults.HomeRun, () =>
      HashSet.has(marks, PlayMarks.InsideTheParkHomeRun)
        ? Option.some(asDefault(homeRun(state)))
        : deadBall(homeRun(state)),
    ),
    Match.orElse(() => Option.none()),
  )
}

/**
 * The player on each base, which the plate appearance keeps when a
 * pitch is thrown, for a ground-rule double's award (OBR rule
 * 5.06(b)(4)(F); coordinator ruling R6, F1).
 */
export const runnersOn = (
  state: GameState,
): PlateAppearanceState["runnersAtPitch"] =>
  Rec.map(state.bases, (runner) => Option.map(runner, (each) => each.player))

/**
 * A home run out of the park: the batter and every runner score (OBR
 * rule 5.05(a)(5)).
 */
const homeRun = (state: GameState): Award => ({
  destinations: runnersAwarded(state, Option.some(crossed), () =>
    Option.some(crossed),
  ),
  allows: deadBallAllows,
})

/**
 * A ground-rule double: the batter reaches second, and each runner
 * advances two bases from the base he held when the pitch was made (OBR
 * rules 5.05(a)(6) and 5.06(b)(4)(F)), and keeps at least the base he is
 * on (coordinator ruling R6, F1).
 */
const groundRuleDouble = (state: GameState): Award => ({
  destinations: runnersAwarded(
    state,
    Option.some(reachedAt(Bases.Second)),
    (base) => Option.some(twoBasesFrom(state, base)),
  ),
  allows: deadBallAllows,
})

/**
 * Two bases from where the runner now on `base` stood at the pitch, or
 * `base` itself if that is farther along.
 */
const twoBasesFrom = (state: GameState, base: Base): Destination => {
  const award = twoBasesAhead[baseAtPitch(state, base)]
  return destinationRank(award) < destinationRank(reachedAt(base))
    ? reachedAt(base)
    : award
}

/**
 * The base held by the runner now on `base` when the pitch was made
 * (coordinator ruling R6, F1): with the pending result `ballInPlay`, the
 * base the plate appearance saw him on when that pitch was thrown, so a
 * runner play recorded after it changes nothing; otherwise the pitch was
 * not recorded, and it is `base`, the one he holds before the play. A
 * runner who was on no base at the pitch is judged from `base` too.
 */
const baseAtPitch = (state: GameState, base: Base): Base => {
  const plate = state.plateAppearance
  const player = Option.map(state.bases[base], (runner) => runner.player)
  const heldAtPitch = (each: Base) =>
    Option.exists(plate.runnersAtPitch[each], (held) =>
      Option.contains(player, held),
    )
  return plate.pending === PendingResults.BallInPlay
    ? Option.getOrElse(Arr.findFirst(baseOrder, heldAtPitch), () => base)
    : base
}

/** An award as a default only: any stated outcome stands beside it. */
const asDefault = (award: Award): Award => ({ ...award, allows: anyOutcome })

/** Every stated outcome stands. */
const anyOutcome = (): boolean => true

/** Whether the marks say the umpire placed the runners (task ruling 2). */
const placedByUmpire = (marks: HashSet.HashSet<PlayMark>): boolean =>
  HashSet.has(marks, PlayMarks.Interference) ||
  HashSet.has(marks, PlayMarks.Obstruction)
