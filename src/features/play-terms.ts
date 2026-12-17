/**
 * What each kind of play brings to its resolution (design section 7.7):
 * its stated outcomes, its runner-play parts, the batter and his default,
 * its award, whether its batter struck out, and its marks.
 */
import { Array as Arr, HashSet, Option } from "effect"
import type { BatterPlay, RunnerPlay } from "../domain/events.ts"
import type { PlayerId } from "../domain/players.ts"
import { BatterResult, type PlayMark } from "../domain/plays.ts"
import type { Destination } from "../domain/resolution.ts"
import type { RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import { balkAward, type Award } from "./awards.ts"
import { awardOfResult, batterDefault } from "./batter-awards.ts"
import {
  batterPlayStated,
  runnerPlayStated,
  type Claims,
  type StatedOutcomes,
} from "./runner-claims.ts"
import { isBalk } from "./support.ts"

/** A play as the step resolves it (design section 7.7). */
export interface Play {
  /**
   * The outcomes supplied by the scorer, keyed by the runner's starting
   * origin.
   */
  readonly stated: StatedOutcomes
  /**
   * The parts of a runner play or the parts listed alongside a batter play.
   */
  readonly parts: ReadonlyArray<RunnerPlayPart>
  /**
   * The expected batter and default destination, or none for a runner play or
   * a foul-fly error.
   */
  readonly batter: Option.Option<readonly [PlayerId, Destination]>
  /**
   * The function that supplies this play's award, or none. For a balk it
   * checks the claimed outcomes for errors.
   */
  readonly awardFor: (claims: Claims) => Option.Option<Award>
  /**
   * Whether the batter struck out. On an out at first this helps decide if the
   * batter became a runner (task ruling 5 and owner ruling R3, point A).
   */
  readonly struckOut: boolean
  /** The play's set of scoring marks, empty for a runner play. */
  readonly marks: HashSet.HashSet<PlayMark>
}

/** A batter play as the step resolves it; its parts are `alongside`. */
export const batterPlayTerms = (
  state: GameState,
  play: typeof BatterPlay.Type,
): Play => {
  const withBatter = (destination: Destination) =>
    [state.plateAppearance.batter, destination] as const
  return {
    stated: batterPlayStated(play.runners),
    parts: play.alongside,
    batter: Option.map(batterDefault(play.result), withBatter),
    awardFor: () => awardOfResult(state, play.result, play.marks),
    struckOut: play.result === BatterResult.enums.Strikeout,
    marks: play.marks,
  }
}

/** A runner play as the step resolves it: no batter, and no marks. */
export const runnerPlayTerms = (
  state: GameState,
  play: typeof RunnerPlay.Type,
): Play => ({
  stated: runnerPlayStated(play.runners),
  parts: play.parts,
  batter: Option.none(),
  awardFor: balkAwardIfAny(state, play.parts),
  struckOut: false,
  marks: HashSet.empty(),
})

/**
 * The balk's award when a part is a balk (OBR rule 6.02(a); coordinator
 * ruling 4), allowing a safe destination beyond it when the play charges
 * an error (coordinator ruling R1, item 4).
 */
const balkAwardIfAny =
  (state: GameState, parts: ReadonlyArray<RunnerPlayPart>) =>
  (claims: Claims): Option.Option<Award> =>
    Arr.some(parts, isBalk)
      ? Option.some(balkAward(state, claims))
      : Option.none()
