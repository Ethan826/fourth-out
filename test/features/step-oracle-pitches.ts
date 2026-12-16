// What a pitch and an observed count do to the plain scorer's state
// (see ./step-oracle.ts), written from the table of design section 8.3
// and coordinator ruling R3, item F1, not from src/features.
import { PitchOutcomes, type PitchOutcome } from "../../src/domain/pitch.ts"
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
 * The state after a pitch, or undefined when it is refused. A no-pitch
 * records no pitch; any other pitch does.
 */
export const pitched = (
  state: Plain,
  outcome: PitchOutcome,
): Plain | undefined => {
  if (state.ended !== "") return undefined
  if (outcome === P.NoPitch) return { ...state, pitchLast: false }
  const next = { ...state, recorded: true, pitchLast: true }
  if (outcome === P.Unknown) return { ...next, known: false }
  if (batted.includes(outcome)) return { ...next, ended: "batted" }
  if (outcome === P.HitBatter) return { ...next, ended: "plunked" }
  if (!state.known) return next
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
    ? { ...state, balls: count.balls, strikes: count.strikes, known: true }
    : undefined
