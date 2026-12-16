// The events of generated games (coordinator ruling R1, item 10). Each
// script number picks one event of the kinds T04 scores, and some it
// refuses. The generator reads the plain scorer's state
// (test/features/step-oracle.ts) to name runners and the batter, so most
// events are legal, and never asks `step`.
import { Bases, PlateBases, type Base } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcomes, type PitchOutcome } from "../../src/domain/pitch.ts"
import {
  BatterResults,
  PlayMarks,
  type BatterResult,
} from "../../src/domain/plays.ts"
import {
  batterUp,
  type Orders,
  type Plain,
} from "../features/step-oracle.ts"
import type { EncodedOutcome, EncodedPart } from "./encoded.ts"
import {
  balk,
  between,
  caughtStealing,
  comment,
  home,
  indifference,
  observed,
  onPitch,
  otherAdvance,
  out,
  override,
  passedBall,
  pickoff,
  pickoffCaughtStealing,
  play,
  reached,
  stolenBase,
  throwTo,
  thrown,
  wildPitch,
  withError,
} from "./plays.ts"
import { baltimoreOrder, detroitOrder } from "./worked/setup.ts"

/** The batting orders of the shared setup, visitors first. */
export const orders: Orders = [detroitOrder, baltimoreOrder]

/** A source of choices: a whole number below the number of choices. */
type Choose = (choices: number) => number

/**
 * The Park–Miller minimal standard generator (Park and Miller, "Random
 * number generators: good ones are hard to find", CACM 1988): the next
 * of a stream of whole numbers from a seed.
 */
export const parkMiller = (seed: number): number =>
  (Math.max(1, seed) * 48271) % 2147483647

/** A stream of choices from one script number. */
const chooser = (seed: number): Choose => {
  let state = parkMiller(seed + 1)
  return (choices) => {
    state = parkMiller(state)
    return state % choices
  }
}

/** One of `items`. */
const oneOf = <A>(choose: Choose, items: ReadonlyArray<A>, fallback: A): A =>
  items[choose(items.length)] ?? fallback

const P = PitchOutcomes

/** Pitch outcomes, weighted toward balls, strikes and fouls. */
const pitchOutcomes: ReadonlyArray<PitchOutcome> = [
  P.Ball,
  P.Ball,
  P.Ball,
  P.Ball,
  P.CalledStrike,
  P.CalledStrike,
  P.SwingingStrike,
  P.Foul,
  P.Foul,
  P.FoulBunt,
  P.FoulTip,
  P.IntentionalBall,
  P.Pitchout,
  P.AutomaticBall,
  P.AutomaticStrike,
  P.MissedBunt,
  P.FoulOnPitchout,
  P.SwingingOnPitchout,
  P.StrikeOfUnknownType,
  P.FoulTipOnBunt,
  P.HitBatter,
  P.Unknown,
  P.NoPitch,
]

/** Rare pitch outcomes that only a T05 play can follow. */
const battedOutcomes: ReadonlyArray<PitchOutcome> = [
  P.InPlay,
  P.InPlayOnPitchout,
]

const R = BatterResults

/** Batter results, weighted toward the five T04 scores. */
const results: ReadonlyArray<BatterResult> = [
  R.Strikeout,
  R.Strikeout,
  R.Strikeout,
  R.Walk,
  R.Walk,
  R.Walk,
  R.HitByPitch,
  R.IntentionalWalk,
  R.IntentionalWalkSignaled,
  R.Single,
]

const baseList: ReadonlyArray<Base> = [Bases.First, Bases.Second, Bases.Third]

/**
 * A stated outcome for a runner on `base`: a stay, an advance, a base
 * behind him (coordinator ruling R2, item 2), a crossing or an out.
 */
const outcomeFor = (choose: Choose, base: Base): EncodedOutcome => {
  const index = baseList.indexOf(base)
  const options: ReadonlyArray<EncodedOutcome> = [
    ...baseList.map(reached),
    home(),
    out(baseList[index + 1] ?? PlateBases.HomePlate),
    out(base),
  ]
  const outcome = oneOf(choose, options, reached(base))
  return choose(10) === 0 ? withError(outcome) : outcome
}

/** The base a steal from `base` is toward. */
const towardFrom = (base: Base) =>
  base === Bases.First
    ? Bases.Second
    : base === Bases.Second
      ? Bases.Third
      : PlateBases.HomePlate

/** A part, most often about a runner on base. */
const partFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
): EncodedPart => {
  const base = oneOf(
    choose,
    occupied.length > 0 ? occupied : baseList,
    Bases.First,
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

/** A runner play: one or two parts, and stated outcomes for some runners. */
const runnerPlayFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
): EncodedGameEvent => {
  const twoParts = choose(4) === 0
  const first = partFor(choose, occupied)
  const parts = twoParts
    ? ([first, partFor(choose, occupied)] as const)
    : ([first] as const)
  const runners = statedFor(choose, occupied, 3)
  return choose(4) === 0 ? between(parts, runners) : onPitch(parts, runners)
}

/** A batter play, most often by the batter at the plate. */
const batterPlayFor = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
  plain: Plain,
): EncodedGameEvent => {
  const result = oneOf(choose, results, R.Walk)
  const batter = choose(15) === 0 ? "d5" : batterUp(plain, orders)
  const runners = statedFor(choose, occupied, 4)
  const alongside =
    choose(3) === 0 && occupied.length > 0 ? [partFor(choose, occupied)] : []
  const marks = choose(40) === 0 ? [PlayMarks.Throw] : []
  return play(result, batter, { runners, alongside, marks })
}

/** A pitch, now and then one put in play. */
const pitchFor = (choose: Choose): EncodedGameEvent =>
  thrown(
    choose(8) === 0
      ? oneOf(choose, battedOutcomes, P.InPlay)
      : PitchOutcomes.Ball,
  )

/** The event a script number picks, given the plain scorer's state. */
export const eventFor = (seed: number, plain: Plain): EncodedGameEvent => {
  const choose = chooser(seed)
  const occupied = baseList.filter(
    (_, index) => plain.bases[index] !== undefined,
  )
  const kind = choose(50)
  if (kind < 16) return thrown(oneOf(choose, pitchOutcomes, P.Ball))
  if (kind === 16) return pitchFor(choose)
  if (kind === 17) return observed(choose(4), choose(3))
  if (kind === 18) return throwTo(oneOf(choose, baseList, Bases.First))
  if (kind === 19) return comment("generated")
  if (kind === 20) {
    return override(oneOf(choose, baseList, Bases.First), "relief1")
  }
  if (kind < 30) return runnerPlayFor(choose, occupied)
  return batterPlayFor(choose, occupied, plain)
}
