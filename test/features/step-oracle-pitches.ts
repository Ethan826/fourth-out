// What a pitch and an observed count do to the plain scorer's state
// (see ./step-oracle.ts), written from the table of design section 8.3
// and coordinator ruling R3, item F1, not from src/features; and
// whether a strikeout's batter may run, from OBR rules 5.05(a)(2) and
// 5.09(a)(4), owner ruling R3, point B, and coordinator rulings R6, F2,
// and R8, F2.
import { Option, Predicate } from "effect"
import { DestinationKinds } from "../../src/domain/bases.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { PitchOutcomes, type PitchOutcome } from "../../src/domain/pitch.ts"
import { statedPlace } from "./step-oracle-places.ts"
import type { Plain } from "./step-oracle-state.ts"

const P = PitchOutcomes
const balls: ReadonlyArray<string> = [
  P.Ball,
  P.IntentionalBall,
  P.Pitchout,
  P.AutomaticBall,
]
const strikes: ReadonlyArray<string> = [
  P.CalledStrike,
  P.SwingingStrike,
  P.AutomaticStrike,
  P.StrikeOfUnknownType,
  P.MissedBunt,
  P.SwingingOnPitchout,
  P.FoulTip,
  P.FoulTipOnBunt,
  P.FoulBunt,
]
const fouls: ReadonlyArray<string> = [P.Foul, P.FoulOnPitchout]
const batted: ReadonlyArray<string> = [P.InPlay, P.InPlayOnPitchout]

/**
 * Third strikes the batter can never run on: a bunt, a ball caught, or
 * an automatic strike, called with no pitch to go uncaught.
 */
const neverUncaught: ReadonlyArray<string> = [
  P.FoulBunt,
  P.FoulTip,
  P.FoulTipOnBunt,
  P.AutomaticStrike,
]

/** First base empty, or two out: the batter is not held. */
const notHeld = (state: Plain) =>
  state.bases[0] === undefined || state.outs === 2

/**
 * Whether a strikeout is refused because its stated batter became a
 * runner and could not: he became one unless he is out at first with
 * no removed force; he could run if, at a recorded third strike or a
 * strike at an unknown count, he was not held and the pitch was none of
 * a foul bunt, a foul tip and an automatic strike, or with neither, if
 * he is not held now.
 */
export const mayNotRun = (
  state: Plain,
  batter: RunnerOutcome | undefined,
): boolean => {
  if (batter === undefined) return false
  const removed =
    Predicate.isTagged(batter, DestinationKinds.Out) &&
    Option.isSome(batter.forceRemovedAtOut)
  const runs = statedPlace(batter) !== -1 || removed
  const onPitch = state.ended === "strikeThree" || state.strikeUnseen
  const could = onPitch ? state.mayRun : notHeld(state)
  return runs && !could
}

/**
 * The state after a pitch, or undefined when it is refused. A no-pitch
 * records no pitch and changes nothing else; any other pitch records
 * one, with whether the batter could run on it as an uncaught third
 * strike, whether it was a strike at an unknown count, and the runners
 * on base.
 */
export const pitched = (
  state: Plain,
  outcome: PitchOutcome,
): Plain | undefined => {
  if (state.ended !== "") return undefined
  if (outcome === P.NoPitch) return { ...state, pitchLast: false }
  const mayRun = notHeld(state) && !neverUncaught.includes(outcome)
  const next = {
    ...state,
    recorded: true,
    pitchLast: true,
    mayRun,
    strikeUnseen: false,
    atPitch: state.bases,
  }
  if (outcome === P.Unknown) return { ...next, known: false }
  if (batted.includes(outcome)) return { ...next, ended: "batted" }
  if (outcome === P.HitBatter) return { ...next, ended: "plunked" }
  if (!state.known) return { ...next, strikeUnseen: strikes.includes(outcome) }
  if (balls.includes(outcome)) {
    const ballsNow = state.balls + 1
    return { ...next, balls: ballsNow, ended: ballsNow === 4 ? "ballFour" : "" }
  }
  const addsStrike =
    strikes.includes(outcome) || (fouls.includes(outcome) && state.strikes < 2)
  const strikesNow = addsStrike ? state.strikes + 1 : state.strikes
  return {
    ...next,
    strikes: strikesNow,
    ended: strikesNow === 3 ? "strikeThree" : "",
  }
}

/** The state after an observed count, which records no pitch. */
export const observedCount = (
  state: Plain,
  count: { readonly balls: number; readonly strikes: number },
): Plain | undefined =>
  state.ended === ""
    ? {
        ...state,
        balls: count.balls,
        strikes: count.strikes,
        known: true,
        strikeUnseen: false,
      }
    : undefined
