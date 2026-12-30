import { Array as Arr, Option, Predicate, Result } from "effect"
import type { UmpireCount } from "../domain/divergence.ts"
import { GameEventKind, type GameEvent, type Pitch } from "../domain/events.ts"
import type { DeviceId, EntryId } from "../domain/ledger.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import { PitchOutcome } from "../domain/pitch.ts"
import { PitchActKind, type PitchActResult } from "../domain/pitch-act.ts"
import {
  ResultChoice, type KeptPitchOutcome, type RecordedResult,
} from "../domain/result-menu.ts"
import { sameHalf } from "../domain/situation.ts"
import { pitchActFor } from "./pitch-act.ts"
import { decideResult } from "./result-decision.ts"
import { runnerPlayAfterContinuation } from "./result-runner-play.ts"
import type { Inconsistency } from "./step.ts"

type PitchNotReady = Exclude<PitchActResult<Inconsistency>, {
  readonly _tag: typeof PitchActKind.enums.Ready
}>

const choice = ResultChoice.enums
const pitchKind = GameEventKind.enums.Pitch

/**
 * “Backing out”, December 29 addition, and C10. Cut the act at the last
 * thrown pitch in the result's half. A no-pitch marker cannot be the cut
 * point. With no such pitch, remove only the result. Keep comments after
 * the result. Retract the original record if nothing remains.
 */
export const mistypedLastPitch = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
) => decideResult(entries, device, named, choice.MistypedLastPitch,
  (result, write) => write(beforePitch(result)))

/**
 * “Backing out”, December 29 addition. Remove the latest strikeout or
 * walk and keep the earlier events and trailing comments. Keep an
 * alongside runner play if it changes the situation on its own.
 * Renumber remaining orders from one, drop forceRemovedAtOut and return
 * any refusal unchanged. The next pitch may ask for the umpire's count.
 */
export const atBatWentOn = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
) => decideResult(entries, device, named, choice.AtBatWentOn,
  (result, write) => Result.flatMap(runnerPlayAfterContinuation(result),
    (kept) => write(Arr.appendAll(prefixEvents(result), Option.toArray(kept)))))

/**
 * “Backing out”, December 29 addition. Replace the latest hit batter's
 * last pitch and result with a ball or called strike and any automatic
 * result. Keep the old pitch's catcher block and runner-going facts.
 * With no thrown pitch in the act, try the new pitch at the result,
 * with neither fact. Pass back the count question or refusal unchanged,
 * including when a hit pitch in another act is pending. With no pitch
 * recorded in the at-bat, remove only the result.
 */
export const keptAtPlate = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  outcome: KeptPitchOutcome, count: Option.Option<UmpireCount>,
) => decideResult(entries, device, named, choice.KeptAtPlate,
  (result, write) => Result.flatMap(keptEvents(result, outcome, count), write))

const keptEvents = (
  result: RecordedResult, outcome: KeptPitchOutcome,
  count: Option.Option<UmpireCount>,
): Result.Result<ReadonlyArray<GameEvent>, PitchNotReady> => {
  if (!result.before.plateAppearance.pitchRecorded) {
    return Result.succeed(prefixEvents(result))
  }
  const checked = replacementPitch(result, outcome, count)
  return Predicate.isTagged(checked, PitchActKind.enums.Ready)
    ? Result.succeed(Arr.appendAll(beforePitch(result),
      Arr.map(checked.events, ({ event }) => event)))
    : Result.fail(checked)
}

const replacementPitch = (
  result: RecordedResult, outcome: KeptPitchOutcome,
  count: Option.Option<UmpireCount>,
) => Option.match(lastPitch(result), {
  onNone: () => pitchActFor(result.before, {
    _tag: pitchKind, outcome, catcherBlocked: false, runnerGoing: false,
  }, count, result.play),
  onSome: ({ before, identity, old }) =>
    pitchActFor(before, { ...old, outcome }, count, identity),
})

const lastPitch = ({ prefix, before }: RecordedResult) =>
  Arr.findLast(prefix, (each) => {
    const { event } = each.event
    return sameHalf(before, each.before) && thrown(event)
      ? Option.some({ before: each.before, identity: each.event, old: event })
      : Option.none()
  })

const thrown = (event: GameEvent): event is typeof Pitch.Type =>
  Predicate.isTagged(event, pitchKind) &&
  event.outcome !== PitchOutcome.enums.NoPitch

const prefixEvents = ({ prefix }: RecordedResult): ReadonlyArray<GameEvent> =>
  Arr.map(prefix, ({ event }) => event.event)

const beforePitch = (result: RecordedResult): ReadonlyArray<GameEvent> =>
  Option.match(lastPitch(result), {
    onNone: () => prefixEvents(result),
    onSome: ({ identity }) => Arr.take(prefixEvents(result), identity.ref.item),
  })
