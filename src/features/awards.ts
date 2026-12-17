/**
 * Awarded advances (design section 7.7; coordinator ruling 4 and rulings
 * R1, items 4 to 6, and R3, item F2): the bases the rules give each
 * runner on a walk, a hit by pitch, catcher's interference, a signaled
 * intentional walk and a balk, and what a stated or implied outcome may
 * say beside the award. The home run's and the ground-rule double's
 * awards, and each result's, are in `batter-awards.ts`.
 */
import { Array as Arr, Option, Order, pipe } from "effect"
import {
  Base,
  RunnerOrigin,
} from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import type { Destination } from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import { OutcomeConflictsWithAward } from "./inconsistencies.ts"
import {
  byDistance,
  isOut,
  oneBaseAhead,
  originOrder,
  reachedAt,
} from "./places.ts"
import type { Claim, Claims } from "./runner-claims.ts"

/** Whether an award allows a claimed destination beside the awarded one. */
type Allows = (claimed: Destination, awarded: Destination) => boolean

/** The award, if any, of the runner on a base. */
type AwardOf = (base: Base) => Option.Option<Destination>

/** An award and the rule for reconciling it with claims. */
export interface Award {
  /**
   * Awarded destinations keyed by starting origin, including the batter.
   * None for a vacant base or a runner the award does not cover.
   */
  readonly destinations: Readonly<
    Record<RunnerOrigin, Option.Option<Destination>>
  >
  /** The rule for accepting a claimed destination given the awarded one. */
  readonly allows: Allows
}

/**
 * A live-ball award is a minimum (OBR rule 5.05(b)(1) and its comment):
 * any out, and any destination at or beyond the award.
 */
export const liveBallAllows: Allows = (claimed, awarded) =>
  isOut(claimed) || Order.isGreaterThanOrEqualTo(byDistance)(claimed, awarded)

/**
 * A dead-ball award other than the balk is exact (design section 7.7):
 * the award itself, or an out at or before the awarded base, since the
 * typed facts cannot say whether it was a passing or an appeal
 * (coordinator ruling R1, item 6).
 */
export const deadBallAllows: Allows = (claimed, awarded) =>
  isOut(claimed)
    ? Order.isLessThanOrEqualTo(byDistance)(claimed, awarded)
    : byDistance(claimed, awarded) === 0

/**
 * The balk's award is a minimum (OBR rule 6.02(a); coordinator ruling
 * 4): any out, the award itself, and a safe destination beyond it only
 * when the play charges an error, since the extra bases are an advance
 * on the wild throw (OBR rule 9.12(a)), never on a wild pitch (OBR rule
 * 9.13(a)).
 */
export const balkAllows =
  (playHasError: boolean): Allows =>
  (claimed, awarded) =>
    isOut(claimed) ||
    byDistance(claimed, awarded) === 0 ||
    (playHasError && Order.isGreaterThan(byDistance)(claimed, awarded))

/**
 * Whether any stated outcome of a play charges an error: one throw can
 * move several runners, and Retrosheet writes it on one of them
 * (coordinator ruling R1, item 4). It reads the declared origins only
 * (coordinator ruling R3, item F3).
 */
export const playHasError = (claims: Claims): boolean =>
  Arr.some(originOrder, (origin) =>
    Option.exists(
      Option.flatMap(claims[origin], (each: Claim) => each.stated),
      chargesError,
    ),
  )

/**
 * The award of a live-ball walk (OBR rule 5.05(b)(1)): the batter
 * reaches first and each forced runner advances one base, as a minimum.
 * An unforced runner has no award: unstated he stays, and any stated
 * destination of his stands (coordinator ruling R3, item F2).
 */
export const liveBallWalk = (state: GameState): Award => ({
  destinations: forcedAdvances(state, noAward),
  allows: liveBallAllows,
})

/**
 * The award of a hit by pitch, catcher's interference and a signaled
 * intentional walk (OBR rule 5.05(b)(1) to (3)), exact: the batter
 * reaches first, each forced runner advances one base, and an unforced
 * runner's award is to stay (coordinator ruling R1, item 5; task ruling
 * 3).
 */
export const deadBallAward = (state: GameState): Award => ({
  destinations: forcedAdvances(state, toStay),
  allows: deadBallAllows,
})

/**
 * The balk's award (OBR rule 6.02(a)): every runner advances one base,
 * beyond it only with an error on the play (coordinator ruling R1, item
 * 4).
 */
export const balkAward = (state: GameState, claims: Claims): Award => ({
  destinations: runnersAwarded(state, Option.none(), toNextBase),
  allows: balkAllows(playHasError(claims)),
})

/**
 * The first claim an award does not allow, in the order of origins, as
 * `OutcomeConflictsWithAward` (design section 7.7). A runner the play
 * names nothing for takes the award, so only claims are checked.
 */
export const conflictWithAward = (
  ref: EventRef,
  claims: Claims,
  award: Award,
): Option.Option<OutcomeConflictsWithAward> => {
  const conflictOf = (origin: RunnerOrigin) =>
    Option.flatMap(claims[origin], ({ destination }) =>
      Option.flatMap(award.destinations[origin], (awarded) =>
        award.allows(destination, awarded)
          ? Option.none()
          : Option.some(
              new OutcomeConflictsWithAward({
                event: ref,
                origin,
                stated: destination,
                awarded,
              }),
            ),
      ),
    )
  return pipe(originOrder, Arr.map(conflictOf), Arr.getSomes, Arr.head)
}

/**
 * An award rule's awards: the batter's, and each runner's from the base
 * he holds, given by `awardOf`; an empty base has none.
 */
export const runnersAwarded = (
  state: GameState,
  batter: Option.Option<Destination>,
  awardOf: (base: Base) => Option.Option<Destination>,
): Award["destinations"] => {
  const ofBase = (base: Base) =>
    Option.flatMap(state.bases[base], () => awardOf(base))
  return {
    [RunnerOrigin.enums.Batter]: batter,
    [Base.enums.First]: ofBase(Base.enums.First),
    [Base.enums.Second]: ofBase(Base.enums.Second),
    [Base.enums.Third]: ofBase(Base.enums.Third),
  }
}

/** Whether a stated outcome charges an error: a handler's or a throw's. */
const chargesError = (outcome: RunnerOutcome): boolean =>
  Arr.some(
    outcome.credits,
    (group) =>
      group.throwingError || Arr.some(group.handlers, (each) => each.madeError),
  )

/**
 * The awards of a batter who is awarded first (OBR rule 5.05(b)): the
 * batter reaches first; a runner is forced, and advances one base, when
 * every base behind him is occupied; an unforced runner gets what
 * `unforced` gives. An empty base has none.
 */
const forcedAdvances = (
  state: GameState,
  unforced: AwardOf,
): Award["destinations"] => {
  const isBehind = (base: Base) => (each: RunnerOrigin) => each !== base
  const forced = (base: Base) =>
    Arr.every(Arr.takeWhile(originOrder, isBehind(base)), occupied(state))
  const awardOf = (base: Base) =>
    forced(base) ? Option.some(oneBaseAhead[base]) : unforced(base)
  return runnersAwarded(
    state,
    Option.some(reachedAt(Base.enums.First)),
    awardOf,
  )
}

/** No award: the runner is not covered by it. */
const noAward: AwardOf = () => Option.none()

/** An award to stay on the base. */
const toStay: AwardOf = (base) => Option.some(reachedAt(base))

/** An award of the next base: third's is home. */
const toNextBase: AwardOf = (base) => Option.some(oneBaseAhead[base])

/** Whether the base before `origin` would be filled by a forced runner. */
const occupied = (state: GameState) => (origin: RunnerOrigin) =>
  origin === RunnerOrigin.enums.Batter || Option.isSome(state.bases[origin])
