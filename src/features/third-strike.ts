/**
 * Whether a strikeout's batter may become a runner (OBR rule
 * 5.05(a)(2); owner ruling R3, point B): only when the third strike
 * leaves first base unoccupied, or occupied with two out, and never on a
 * foul bunt or a foul tip, since the batter is out on the bunt (OBR rule
 * 5.09(a)(4)) and a foul tip is a ball caught (OBR, Definitions of
 * Terms, "Foul Tip"), and never on an automatic strike, which throws no
 * pitch (coordinator ruling R6, F2). Which pitch was the third strike is
 * read as coordinator ruling R8, F2, says.
 */
import { Array as Arr, Option } from "effect"
import { Base, RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { BatterPlay } from "../domain/events.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import {
  CountEffect,
  PendingResult,
  PitchOutcome,
  countEffectOf,
  type Count,
} from "../domain/pitch.ts"
import { BatterResult } from "../domain/plays.ts"
import type { GameState } from "../domain/state.ts"
import { countAfter, pendingAfter } from "./count.ts"
import { BatterMayNotRun } from "./inconsistencies.ts"
import { becameRunner, destinationOf, statesForceRemoved } from "./places.ts"

/** The outs with which first base occupied does not hold the batter. */
const twoOut = 2

/**
 * The third strikes on which the batter is out whatever follows: a foul
 * bunt, a foul tip, a foul tip on a bunt, and an automatic strike, which
 * is called with no pitch thrown, so no pitch goes uncaught (coordinator
 * ruling R6, F2).
 */
const neverRun: ReadonlyArray<PitchOutcome> = [
  PitchOutcome.enums.FoulBunt,
  PitchOutcome.enums.FoulTip,
  PitchOutcome.enums.FoulTipOnBunt,
  PitchOutcome.enums.AutomaticStrike,
]

/**
 * The effects of a pitch that always adds a strike. A foul adds one only
 * below two strikes, so it is never a third strike (OBR, Definitions of
 * Terms, "Strike"; coordinator ruling R8, F2).
 */
const addsAStrike: ReadonlyArray<CountEffect> = [
  CountEffect.enums.AddStrike,
  CountEffect.enums.AddStrikeAlways,
]

/**
 * What a pitch, thrown in this state, fixes for a strikeout that follows
 * it (owner ruling R3, point B; coordinator ruling R8, F2): when the
 * strikeout would be on this pitch, whether the batter could run on it,
 * and none otherwise. The strikeout is on this pitch when the pitch makes
 * a known third strike, or adds a strike and leaves the count unknown,
 * since a scorer who missed a later pitch records it as unknown. He could
 * run when first base was unoccupied or two were out, and the pitch was
 * none of a foul bunt, a foul tip and an automatic strike.
 */
export const thirdStrikeMoment = (
  state: GameState,
  outcome: PitchOutcome,
): Option.Option<boolean> =>
  mayBeThirdStrike(state.plateAppearance.count, outcome)
    ? Option.some(!Arr.contains(neverRun, outcome) && mayRunIn(state))
    : Option.none()

/**
 * `BatterMayNotRun` when a strikeout's stated outcome says the batter
 * became a runner (safe, home, an out beyond first, or an out at first
 * with `forceRemovedAtOut`) and he could not. When the strikeout is on a
 * recorded pitch it is judged as things stood when that pitch was thrown,
 * so a runner play between the pitch and the play changes nothing;
 * otherwise the third strike was not recorded, and it is judged on the
 * state before the play.
 */
export const batterMayNotRun = (
  state: GameState,
  ref: EventRef,
  play: typeof BatterPlay.Type,
): Option.Option<BatterMayNotRun> => {
  const mayRun = Option.getOrElse(
    state.plateAppearance.mayRunOnThirdStrike,
    () => mayRunIn(state),
  )
  return play.result === BatterResult.enums.Strikeout &&
    Option.exists(play.runners[RunnerOrigin.enums.Batter], statesRunner) &&
    !mayRun
    ? Option.some(new BatterMayNotRun({ event: ref }))
    : Option.none()
}

/**
 * Whether a strikeout after this pitch, from this count, is on it: the
 * pitch makes a known third strike, or adds a strike and leaves the count
 * unknown.
 */
const mayBeThirdStrike = (count: Count, outcome: PitchOutcome): boolean =>
  pendingAfter(count, outcome) === PendingResult.enums.ThirdStrike ||
  (Option.isNone(countAfter(count, outcome)) &&
    Arr.contains(addsAStrike, countEffectOf[outcome]))

/** First base unoccupied, or occupied with two out. */
const mayRunIn = (state: GameState): boolean =>
  Option.isNone(state.bases[Base.enums.First]) || state.outs === twoOut

/** Whether a stated outcome says the batter became a runner. */
const statesRunner = (outcome: RunnerOutcome): boolean =>
  becameRunner(destinationOf(outcome), statesForceRemoved(outcome))
