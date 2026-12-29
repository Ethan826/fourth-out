import { Match, Option, Predicate, Result, Schema } from "effect"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickResultKind, ShortCountFix, type ClickActResult, type ClickAnswers,
  type ClickEntry, type ClickResult, type PlayClick,
} from "../domain/click-play.ts"
import {
  RuleDivergence, type BatterPlayDivergence, type UmpireCount,
} from "../domain/divergence.ts"
import { nextItem, type EffectiveEvent } from "../domain/effective.ts"
import { GameEventKind, type Pitch } from "../domain/events.ts"
import { PlayButton } from "../domain/likely-results.ts"
import { PendingResult, PitchOutcome } from "../domain/pitch.ts"
import type { GameState } from "../domain/state.ts"
import { clickPlaces } from "./click-entry.ts"
import { runnerKindOf } from "./click-parts.ts"
import { playWithDivergence, type ClickIdentity } from "./click-play.ts"
import { continuedPitch, offeredCount } from "./pitch-continuation.ts"
import { step, type Inconsistency } from "./step.ts"

type Decision = ClickActResult<Inconsistency>
type PlayDecision = ClickResult<Inconsistency>
type AddedPitch = EffectiveEvent<typeof Pitch.Type>
type Divergence = typeof BatterPlayDivergence.Type
const kind = ClickResultKind.enums
type ReadyAct = Extract<Decision, { readonly _tag: typeof kind.Ready }>
const button = ClickButton.enums
const fix = ShortCountFix.enums
const isTableButton = Schema.is(PlayButton)

interface Attempt {
  readonly state: GameState
  readonly click: PlayClick
  readonly entry: ClickEntry
  readonly answers: ClickAnswers
  readonly identity: ClickIdentity
}

/** Check a click as one act, adding a pitch only when the result needs it. */
export const actFor = (
  state: GameState, click: PlayClick, entry: ClickEntry,
  answers: ClickAnswers, identity: ClickIdentity,
): Decision => {
  const attempt = { state, click, entry, answers, identity }
  if (!needsInPlay(state, click.button)) {
    return withShortCount(attempt, tryPlay(attempt, Option.none()))
  }
  const places = clickPlaces(state, click.button, entry)
  if (Result.isFailure(places)) {
    return { _tag: kind.Misfit, reason: places.failure }
  }
  return withPitch(attempt, PitchOutcome.enums.InPlay)
}

const needsInPlay = ({ plateAppearance }: GameState, selected: ClickButton) =>
  plateAppearance.pitchRecorded && needsBallInPlay(selected) &&
  Match.value(plateAppearance.pending).pipe(
    Match.whenOr(PendingResult.enums.Open, PendingResult.enums.FourthBall,
      PendingResult.enums.ThirdStrike, () => true),
    Match.orElse(() => false),
  )

const needsBallInPlay = (selected: ClickButton) =>
  Match.value(selected).pipe(
    Match.whenOr(button.HomeRun, button.InsideTheParkHomeRun,
      button.GroundRuleDouble, button.CatchersInterference, () => true),
    Match.orElse((each) =>
      isTableButton(each) && Option.isNone(runnerKindOf(each))),
  )

const tryPlay = (
  { state, click, entry, answers, identity }: Attempt,
  divergence: Option.Option<Divergence>,
) => playWithDivergence(state, click, entry, answers, identity, divergence)

const withPitch = (attempt: Attempt, outcome: PitchOutcome): Decision => {
  const { identity } = attempt
  const pitch: AddedPitch = {
    ...identity,
    event: { _tag: GameEventKind.enums.Pitch, outcome,
      catcherBlocked: false, runnerGoing: false, divergence: Option.none() },
  }
  const applied = step(attempt.state, pitch)
  return Result.isSuccess(applied)
    ? playAfterPitch(attempt, pitch, applied.success.after)
    : withContinuedPitch(attempt, pitch, applied.failure)
}

const withContinuedPitch = (
  attempt: Attempt, pitch: AddedPitch, refusal: Inconsistency,
): Decision => {
  const offered = offeredCount(attempt.state, refusal)
  if (Option.isNone(offered)) return { _tag: kind.Refused, refusal }
  const count = attempt.answers.umpireCount
  const marked = continuedPitch(
    pitch, Option.getOrElse(count, () => offered.value),
  )
  const applied = step(attempt.state, marked)
  if (Result.isFailure(applied)) {
    return { _tag: kind.Refused, refusal: applied.failure }
  }
  const act = playAfterPitch(attempt, marked, applied.success.after)
  return Option.isSome(count) ? act : askForCount(act, offered.value)
}

const askForCount = (act: Decision, offered: UmpireCount): Decision =>
  Predicate.isTagged(act, kind.Ready)
    ? { _tag: kind.UmpireCount, offered, uncounted: act.uncounted } : act

const playAfterPitch = (
  attempt: Attempt, pitch: AddedPitch, state: GameState,
): Decision => {
  const after = {
    ...attempt, state, identity: nextItem(pitch),
  }
  return asAct(tryPlay(after, Option.none()), Option.some(pitch))
}

const withShortCount = (attempt: Attempt, play: PlayDecision): Decision => {
  if (!Predicate.isTagged(play, kind.Refused)) return asAct(play, Option.none())
  const divergence = divergenceFor(attempt.click.button, play.refusal)
  if (Option.isNone(divergence)) return play
  return Option.match(attempt.answers.shortCount, {
    onNone: (): Decision => ({
      _tag: kind.ShortCount, refusal: play.refusal,
      fixes: [fix.MissedPitch, fix.UmpireLostCount],
    }),
    onSome: (selected): Decision => selected === fix.MissedPitch
      ? withPitch(attempt, PitchOutcome.enums.Unknown)
      : asAct(tryPlay(attempt, divergence), Option.none()),
  })
}

const divergenceFor = (
  selected: ClickButton, refusal: Inconsistency,
): Option.Option<Divergence> => {
  if (selected === button.Walk &&
    Predicate.isTagged(refusal, "WalkWithoutFourBalls")) {
    return Option.some(RuleDivergence.enums.MissedCountWalk)
  }
  return selected === button.Strikeout &&
    Predicate.isTagged(refusal, "StrikeoutWithoutThreeStrikes")
    ? Option.some(RuleDivergence.enums.MissedCountStrikeout) : Option.none()
}

const asAct = (
  play: PlayDecision, pitch: Option.Option<AddedPitch>,
): Decision => {
  if (!Predicate.isTagged(play, kind.Ready)) return play
  const events: ReadyAct["events"] =
    Option.isSome(pitch) ? [pitch.value, play.play] : [play.play]
  return { _tag: kind.Ready, events, uncounted: play.uncounted }
}
