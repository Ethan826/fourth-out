// The plays of generated games (coordinator ruling R1, item 10; T05's
// task, Properties): runner-play parts, stated outcomes, runner plays,
// and batter plays of every result with marks, orders and removed
// forces, among them strikeouts whose batter is stated as a runner
// (owner ruling R3). The generator reads the plain scorer's state
// (test/features/step-oracle.ts) to name runners and the batter, and
// never asks `step`. Some plays state an outcome for every runner, as
// ./game-coherent.ts builds them.
import {
  Base,
  PlateBase,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import {
  BatterResult,
  PlayMark,
} from "../../src/domain/plays.ts"
import {
  batterUp,
  type Orders,
  type Plain,
} from "../features/step-oracle.ts"
import { oneOf, type Choose } from "./choices.ts"
import type { EncodedOutcome, EncodedPart } from "./encoded.ts"
import { coherentFor } from "./game-coherent.ts"
import {
  balk,
  between,
  caughtStealing,
  home,
  indifference,
  onPitch,
  otherAdvance,
  out,
  passedBall,
  pickoff,
  pickoffCaughtStealing,
  play,
  reached,
  stolenBase,
  wildPitch,
  withError,
} from "./plays.ts"
import { baltimoreOrder, detroitOrder } from "./worked/setup.ts"

/** The batting orders of the shared setup, visitors first. */
export const orders: Orders = [detroitOrder, baltimoreOrder]

const R = BatterResult.enums
const B = RunnerOrigin.enums.Batter

/** Batter results: every one, weighted toward strikeouts and outs. */
const results: ReadonlyArray<BatterResult> = [
  R.Strikeout,
  R.Strikeout,
  R.Strikeout,
  R.Walk,
  R.Walk,
  R.HitByPitch,
  R.IntentionalWalk,
  R.IntentionalWalkSignaled,
  R.FieldedOut,
  R.FieldedOut,
  R.FieldedOut,
  R.Single,
  R.Single,
  R.Double,
  R.Triple,
  R.HomeRun,
  R.GroundRuleDouble,
  R.ReachedOnError,
  R.FieldersChoice,
  R.FieldersChoice,
  R.CatchersInterference,
  R.FoulFlyError,
  R.FoulFlyError,
]

const baseList: ReadonlyArray<Base> = [
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** Every mark. */
const markList: ReadonlyArray<PlayMark> = Object.values(PlayMark.enums)

/**
 * A stated outcome for a runner on `base`: a stay, an advance, a base
 * behind him (coordinator ruling R2, item 2), a crossing or an out.
 */
const outcomeFor = (choose: Choose, base: Base): EncodedOutcome => {
  const index = baseList.indexOf(base)
  const options: ReadonlyArray<EncodedOutcome> = [
    ...baseList.map(reached),
    home(),
    out(baseList[index + 1] ?? PlateBase.enums.HomePlate),
    out(base),
  ]
  const outcome = oneOf(choose, options, reached(base))
  return choose(10) === 0 ? withError(outcome) : outcome
}

/** The base a steal from `base` is toward. */
const towardFrom = (base: Base) =>
  base === Base.enums.First
    ? Base.enums.Second
    : base === Base.enums.Second
      ? Base.enums.Third
      : PlateBase.enums.HomePlate

/** A part, most often about a runner on base. */
export const partFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
): EncodedPart => {
  const base = oneOf(
    choose,
    occupied.length > 0 ? occupied : baseList,
    Base.enums.First,
  )
  const toward = towardFrom(base)
  const parts: ReadonlyArray<EncodedPart> = [
    stolenBase(toward),
    stolenBase(toward),
    caughtStealing(toward),
    caughtStealing(toward),
    pickoff(base),
    pickoffCaughtStealing(toward),
    wildPitch,
    passedBall,
    balk,
    indifference,
    otherAdvance,
  ]
  return oneOf(choose, parts, wildPitch)
}

/** Stated outcomes for some of the runners on base. */
const statedFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
  odds: number,
) =>
  Object.fromEntries(
    occupied
      .filter(() => choose(odds) === 0)
      .map((base) => [base, outcomeFor(choose, base)] as const),
  )

/** No mark, one, or now and then two. */
const marksFor = (choose: Choose): Array<PlayMark> => {
  if (choose(4) !== 0) return []
  const first = oneOf(choose, markList, PlayMark.enums.Throw)
  const second = oneOf(choose, markList, PlayMark.enums.Throw)
  return choose(3) === 0 && second !== first ? [first, second] : [first]
}

/** A runner play: one or two parts, and stated outcomes for some runners. */
export const runnerPlayFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
  plain: Plain,
): EncodedGameEvent => {
  const twoParts = choose(4) === 0
  const first = partFor(choose, occupied)
  const parts = twoParts
    ? ([first, partFor(choose, occupied)] as const)
    : ([first] as const)
  const runners =
    choose(4) === 0
      ? coherentFor(choose, plain, false)
      : statedFor(choose, occupied, 3)
  return choose(4) === 0 ? between(parts, runners) : onPitch(parts, runners)
}

/**
 * A strikeout's batter stated as a runner (owner ruling R3, points A and
 * B): safe at first, or out at first with the force removed.
 */
const strikeoutRunner = (choose: Choose): EncodedOutcome =>
  choose(2) === 0
    ? reached(Base.enums.First)
    : out(Base.enums.First, { forceRemovedAtOut: true })

/**
 * A strikeout by the batter at the plate, with the batter stated as a
 * runner and nothing else stated (coordinator ruling R8, F2).
 */
export const strikeoutRunnerFor = (
  choose: Choose,
  plain: Plain,
  battingOrders: Orders,
): EncodedGameEvent =>
  play(R.Strikeout, batterUp(plain, battingOrders), {
    runners: { [B]: strikeoutRunner(choose) },
  })

/**
 * A batter play, most often by the batter at the plate, of `result`,
 * drawn from every result unless given.
 */
export const batterPlayFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
  plain: Plain,
  battingOrders: Orders,
  result: BatterResult = oneOf(choose, results, R.Walk),
): EncodedGameEvent => {
  const batter = choose(15) === 0 ? "d5" : batterUp(plain, battingOrders)
  const statesBatter = result !== R.FoulFlyError || choose(10) === 0
  const ranOnStrike = result === R.Strikeout && choose(4) === 0
  const runners =
    choose(2) === 0
      ? coherentFor(choose, plain, statesBatter)
      : {
          ...statedFor(choose, occupied, 4),
          ...(ranOnStrike ? { [B]: strikeoutRunner(choose) } : {}),
        }
  const alongside =
    choose(3) === 0 && occupied.length > 0 ? [partFor(choose, occupied)] : []
  return play(result, batter, { runners, alongside, marks: marksFor(choose) })
}
