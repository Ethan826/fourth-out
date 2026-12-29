import { Array as Arr, HashSet, Match, Option, Result } from "effect"
import {
  nextItem, type EffectiveEvent, type EventIdentity,
} from "../domain/effective.ts"
import { GameEventKind, type BatterPlay, type Pitch } from "../domain/events.ts"
import type { UmpireCount } from "../domain/divergence.ts"
import {
  PitchActKind, type PitchActResult, type TypedPitch,
} from "../domain/pitch-act.ts"
import { PendingResult, PitchOutcome } from "../domain/pitch.ts"
import { BatterResult } from "../domain/plays.ts"
import type { GameState } from "../domain/state.ts"
import { unstated } from "./click-outcomes.ts"
import { continuedPitch, offeredCount } from "./pitch-continuation.ts"
import { step, type Inconsistency } from "./step.ts"

type Decision = PitchActResult<Inconsistency>
type PitchEvent = EffectiveEvent<typeof Pitch.Type>
const kind = PitchActKind.enums
const pending = PendingResult.enums
const result = BatterResult.enums

/**
 * Give the batter play settled by a marked or unmarked pitch, with only
 * the batter and result stated. Return none if the pitch is refused or
 * leaves anything other than ball four, strike three or a hit batter.
 */
export const resultOf = (
  state: GameState, pitch: PitchEvent,
): Option.Option<typeof BatterPlay.Type> =>
  Option.flatMap(Result.getSuccess(step(state, pitch)), ({ after }) =>
    playAfter(after, pitch.event.outcome))

/**
 * Check a typed pitch and its automatic result as one act. A refused pitch
 * after ball four or strike three asks for the umpire's count if absent.
 * Every returned event passed the step. A result uses the next item in
 * the same record version. An unneeded count is ignored.
 */
export const pitchActFor = (
  state: GameState, pitch: TypedPitch, umpireCount: Option.Option<UmpireCount>,
  identity: EventIdentity,
): Decision => {
  const effective = {
    ...identity, event: { ...pitch, divergence: Option.none() },
  }
  const trial = step(state, effective)
  return Result.isSuccess(trial) ? finish(effective, trial.success.after)
    : continueAt(state, effective, umpireCount, trial.failure)
}

const continueAt = (
  state: GameState, pitch: PitchEvent, count: Option.Option<UmpireCount>,
  refusal: Inconsistency,
): Decision => {
  const offered = offeredCount(state, refusal)
  if (Option.isNone(offered)) return { _tag: kind.Refused, refusal }
  if (Option.isNone(count)) {
    return { _tag: kind.UmpireCount, offered: offered.value }
  }
  const marked = continuedPitch(pitch, count.value)
  const trial = step(state, marked)
  return Result.isSuccess(trial) ? finish(marked, trial.success.after)
    : { _tag: kind.Refused, refusal: trial.failure }
}

const finish = (pitch: PitchEvent, after: GameState): Decision => {
  const play = playAfter(after, pitch.event.outcome)
  if (Option.isNone(play)) return { _tag: kind.Ready, events: [pitch] }
  const effective = { ...nextItem(pitch), event: play.value }
  const trial = step(after, effective)
  return Result.isSuccess(trial)
    ? { _tag: kind.Ready, events: [pitch, effective] }
    : { _tag: kind.Refused, refusal: trial.failure }
}

const playAfter = (after: GameState, outcome: PitchOutcome) =>
  Option.map(settledResult(after.plateAppearance.pending, outcome),
    (each): typeof BatterPlay.Type => ({
      _tag: GameEventKind.enums.BatterPlay,
      assertedBatter: after.plateAppearance.batter,
      result: each,
      fielders: Arr.empty(),
      battedBall: Option.none(),
      marks: HashSet.empty(),
      alongside: Arr.empty(),
      divergence: Option.none(),
      runners: unstated,
    }))

const settledResult = (ended: PendingResult, outcome: PitchOutcome) =>
  Match.value(ended).pipe(
    Match.when(pending.FourthBall,
      () => Option.some(outcome === PitchOutcome.enums.IntentionalBall
        ? result.IntentionalWalk : result.Walk)),
    Match.when(pending.ThirdStrike, () => Option.some(result.Strikeout)),
    Match.when(pending.PitchHitBatter, () => Option.some(result.HitByPitch)),
    Match.whenOr(pending.Open, pending.BallInPlay, () => Option.none()),
    Match.exhaustive,
  )
