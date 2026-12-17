// The events of generated games (coordinator ruling R1, item 10). Each
// script number picks one event of every kind the step scores, and some
// it refuses. The generator reads the plain scorer's state
// (test/features/step-oracle.ts) to name runners and the batter, so most
// events are legal, and never asks `step`. The plays are built in
// ./game-plays.ts. After a strike at an unknown count, a batter play is
// now and then a strikeout whose batter runs (coordinator ruling R8, F2).
import { Base } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import type { Orders, Plain } from "../features/step-oracle.ts"
import { chooser, oneOf, type Choose } from "./choices.ts"
import {
  batterPlayFor,
  orders,
  runnerPlayFor,
  strikeoutRunnerFor,
} from "./game-plays.ts"
import { comment, observed, override, throwTo, thrown } from "./plays.ts"

export { parkMiller } from "./choices.ts"
export { orders } from "./game-plays.ts"

const P = PitchOutcome.enums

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

/** Pitches put in play, which only a batted-ball result can follow. */
const battedOutcomes: ReadonlyArray<PitchOutcome> = [
  P.InPlay,
  P.InPlayOnPitchout,
]

const baseList: ReadonlyArray<Base> = [
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** A pitch, now and then one put in play. */
const pitchFor = (choose: Choose): EncodedGameEvent =>
  thrown(
    choose(3) === 0
      ? oneOf(choose, battedOutcomes, P.InPlay)
      : PitchOutcome.enums.Ball,
  )

/** The event a script number picks, given the plain scorer's state. */
export const eventFor = (
  seed: number, plain: Plain, battingOrders: Orders = orders,
): EncodedGameEvent => {
  const choose = chooser(seed)
  const occupied = baseList.filter(
    (_, index) => plain.bases[index] !== undefined,
  )
  const kind = choose(50)
  if (kind < 16) return thrown(oneOf(choose, pitchOutcomes, P.Ball))
  if (kind === 16) return pitchFor(choose)
  if (kind === 17) return observed(choose(4), choose(3))
  if (kind === 18) return throwTo(oneOf(choose, baseList, Base.enums.First))
  if (kind === 19) return comment("generated")
  if (kind === 20) {
    return override(oneOf(choose, baseList, Base.enums.First), "relief1")
  }
  if (kind < 30) return runnerPlayFor(choose, occupied, plain)
  if (plain.strikeUnseen && choose(2) === 0) {
    return strikeoutRunnerFor(choose, plain, battingOrders)
  }
  return groundRuleNow(choose, occupied, plain)
    ? batterPlayFor(
        choose,
        occupied,
        plain,
        battingOrders,
        BatterResult.enums.GroundRuleDouble,
      )
    : batterPlayFor(choose, occupied, plain, battingOrders)
}

/**
 * Whether to play a ground-rule double now: now and then while a ball
 * is in play with a runner on, so that some come after a runner play
 * recorded since the pitch (coordinator ruling R6, F1).
 */
const groundRuleNow = (
  choose: Choose,
  occupied: ReadonlyArray<Base>,
  plain: Plain,
): boolean =>
  plain.ended === "batted" && occupied.length > 0 && choose(3) === 0
