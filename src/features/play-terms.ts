/**
 * What each kind of play brings to its resolution (design section 7.7):
 * its stated outcomes, its runner-play parts, the batter and his default,
 * and its award; and the resolution the step hands back (section 8.2).
 */
import { Array as Arr, Match, Option } from "effect"
import { Bases } from "../domain/bases.ts"
import type { BatterPlay, RunnerPlay } from "../domain/events.ts"
import type { PlayerId } from "../domain/players.ts"
import { BatterResults, type BatterResult } from "../domain/plays.ts"
import type {
  Destination,
  Resolution,
  ResolvedOutcomes,
} from "../domain/resolution.ts"
import type { RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import {
  balkAward,
  deadBallAward,
  liveBallWalk,
  type Award,
} from "./awards.ts"
import { outAt, reachedAt } from "./places.ts"
import { outsAfter, outsOf, outsPerHalf } from "./resolve.ts"
import {
  batterPlayStated,
  runnerPlayStated,
  type Claims,
  type StatedOutcomes,
} from "./runner-claims.ts"
import { isBalk } from "./support.ts"

/**
 * A play as the step resolves it: its stated outcomes, its parts, the
 * batter with his default destination (none on a runner play), and its
 * award, which may read the claims (the balk's reads their errors).
 */
export interface Play {
  readonly stated: StatedOutcomes
  readonly parts: ReadonlyArray<RunnerPlayPart>
  readonly batter: Option.Option<readonly [PlayerId, Destination]>
  readonly awardFor: (claims: Claims) => Option.Option<Award>
}

/** A batter play as the step resolves it; its parts are `alongside`. */
export const batterPlayTerms = (
  state: GameState,
  play: typeof BatterPlay.Type,
): Play => ({
  stated: batterPlayStated(play.runners),
  parts: play.alongside,
  batter: Option.some([
    state.plateAppearance.batter,
    batterDefault(play.result),
  ] as const),
  awardFor: awardOfResult(state, play.result),
})

/** A runner play as the step resolves it: no batter. */
export const runnerPlayTerms = (
  state: GameState,
  play: typeof RunnerPlay.Type,
): Play => ({
  stated: runnerPlayStated(play.runners),
  parts: play.parts,
  batter: Option.none(),
  awardFor: balkAwardIfAny(state, play.parts),
})

/**
 * The resolution of an applied play (design section 8.2; coordinator
 * ruling R1, item 7): the play with its resolved outcomes, and the third
 * out when the play makes it, with its runner when the play has one out.
 */
export const resolutionOf = (
  state: GameState,
  play: typeof BatterPlay.Type | typeof RunnerPlay.Type,
  outcomes: ResolvedOutcomes,
): Resolution => {
  const outs = outsOf(outcomes)
  const onlyOut = Arr.length(outs) === 1 ? Arr.head(outs) : Option.none()
  return {
    play: { play, outcomes },
    thirdOut:
      outsAfter(state, outcomes) >= outsPerHalf
        ? Option.some({ origin: onlyOut })
        : Option.none(),
  }
}

/**
 * The batter's default destination (design section 7.7): first on the
 * walks and the hit by pitch; out at first on a strikeout (coordinator
 * ruling 6).
 */
const batterDefault = (result: BatterResult): Destination =>
  result === BatterResults.Strikeout
    ? outAt(Bases.First)
    : reachedAt(Bases.First)

/**
 * The award of a batter result (design section 7.7): a live-ball award
 * on a walk and a pitched intentional walk; a dead-ball award on a hit by
 * pitch and a signaled intentional walk; none on a strikeout, which is
 * not an award (coordinator ruling R1, item 6).
 */
const awardOfResult =
  (state: GameState, result: BatterResult) =>
  (): Option.Option<Award> =>
    Match.value(result).pipe(
      Match.whenOr(BatterResults.Walk, BatterResults.IntentionalWalk, () =>
        Option.some(liveBallWalk(state)),
      ),
      Match.whenOr(
        BatterResults.HitByPitch,
        BatterResults.IntentionalWalkSignaled,
        () => Option.some(deadBallAward(state)),
      ),
      Match.orElse(() => Option.none()),
    )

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
