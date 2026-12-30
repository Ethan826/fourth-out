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

const choice = ResultChoice.enums
const pitchKind = GameEventKind.enums.Pitch

/** Cut the latest result back to before the last thrown pitch in its half. */
export const mistypedLastPitch = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
) => decideResult(entries, device, named, choice.MistypedLastPitch,
  (result, write) => write(beforePitch(result)))

/**
 * Remove the latest strikeout or walk. Keep its pitches and any runner
 * play that changes the situation and is legal on its own.
 */
export const atBatWentOn = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
) => decideResult(entries, device, named, choice.AtBatWentOn,
  (result, write) => Result.flatMap(runnerPlayAfterContinuation(result),
    (kept) => write(Arr.appendAll(prefixEvents(result), Option.toArray(kept)))))

/**
 * Replace the latest hit batter's pitch by a ball or called strike. Remove
 * only the result if the at-bat has no recorded pitches. Pass back the
 * pitch check's questions or refusals before proposing a write.
 */
export const keptAtPlate = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  outcome: KeptPitchOutcome, count: Option.Option<UmpireCount>,
) => decideResult(entries, device, named, choice.KeptAtPlate,
  (result, write) => Result.flatMap(keptEvents(result, outcome, count), write))

type PitchNotReady = Exclude<PitchActResult<Inconsistency>, {
  readonly _tag: typeof PitchActKind.enums.Ready
}>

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
