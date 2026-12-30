import { Array as Arr, Option, Predicate, Result } from "effect"
import {
  ClickResultKind, type ClickAnswers, type ClickEntry, type ClickResult,
} from "../domain/click-play.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import type { DeviceId, EntryId } from "../domain/ledger.ts"
import type { RunnerButton } from "../domain/on-pitch.ts"
import {
  ResultChoice, type ChangedResult, type RecordedResult,
} from "../domain/result-menu.ts"
import type { Decided } from "./decide.ts"
import { playOnPitch } from "./on-pitch-play.ts"
import { decideResult, type ResultMenuRefusal } from "./result-decision.ts"
import { plainResult } from "./result-menu.ts"
import type { Inconsistency } from "./step.ts"

type Checked = ClickResult<Inconsistency>
type Ready = Extract<Checked, {
  readonly _tag: typeof ClickResultKind.enums.Ready
}>
type Answer = Result.Result<
  ChangedResult<Decided>, ResultMenuRefusal | Exclude<Checked, Ready>
>

/**
 * “Backing out”, December 29 addition. Replace the latest result from
 * its plain form, keeping earlier events and trailing comments. Allow
 * a runner button or none. Return questions, misfits and refusals as
 * given by playOnPitch. A proposal includes every uncounted crossing.
 */
export const changeResult = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  button: Option.Option<RunnerButton>, entry: ClickEntry, answers: ClickAnswers,
): Answer => change(entries, device, named, ResultChoice.enums.ChangeResult,
  (result) =>
    playOnPitch(result.before, plainResult(result), button, entry, answers,
      result.play))

/**
 * “The play”, runner timing after a result. While the latest result
 * asks, join a runner play to the recorded play, with its batter facts.
 * The step decides legality even without a button offer. Pass back
 * questions, misfits or refusals, or propose one correction with the
 * uncounted crossings, the act's earlier events and trailing comments.
 */
export const joinOnPitch = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  button: RunnerButton, entry: ClickEntry, answers: ClickAnswers,
): Answer => change(entries, device, named, ResultChoice.enums.JoinOnPitch,
  ({ before, play }) =>
    playOnPitch(before, play.event, Option.some(button), entry, answers, play))

const change = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  choice: ResultChoice, trial: (result: RecordedResult) => Checked,
): Answer => decideResult(entries, device, named, choice, (result, write) =>
  Result.flatMap(ready(trial(result)), ({ play, uncounted }) =>
    Result.map(write(Arr.append(
      Arr.map(result.prefix, ({ event }) => event.event), play.event,
    )), (decided) => ({ decided, uncounted }))))

const ready = (
  checked: Checked,
): Result.Result<Ready, Exclude<Checked, Ready>> =>
  Predicate.isTagged(checked, ClickResultKind.enums.Ready)
    ? Result.succeed(checked) : Result.fail(checked)
