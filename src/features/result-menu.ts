import { Array as Arr, Equal, HashSet, Option } from "effect"
import type { BatterPlay } from "../domain/events.ts"
import type { LikelyResults } from "../domain/likely-results.ts"
import type { RunnerButton } from "../domain/on-pitch.ts"
import { BatterResult, PlayMark } from "../domain/plays.ts"
import {
  ResultChoice, type OnPitchOffer, type RecordedResult,
} from "../domain/result-menu.ts"
import { unstated } from "./click-outcomes.ts"
import { onPitchChoices, startingEntry } from "./on-pitch-choices.ts"
import { runnerButtonsAfter } from "./runner-buttons-after.ts"
import type { Inconsistency } from "./step.ts"

const choice = ResultChoice.enums
const mark = PlayMark.enums
const outMarks: ReadonlyArray<PlayMark> = [
  mark.ForceOut, mark.DoublePlay, mark.GroundedIntoDoublePlay,
  mark.LinedIntoDoublePlay, mark.TriplePlay,
]

/** Give the latest result's menu in display order, with two choices for HBP. */
export const choicesOn = (
  result: RecordedResult,
): ReadonlyArray<ResultChoice> =>
  hitBatter(result) ? [choice.MistypedLastPitch, choice.KeptAtPlate]
    : [choice.MistypedLastPitch, choice.AtBatWentOn, choice.ChangeResult]

/**
 * Whether the latest result asks when a runner play happened. Hit batters,
 * existing alongside parts and any out mark close the question.
 */
export const asksOnPitch = (result: RecordedResult): boolean =>
  !hitBatter(result) && !hasAlongside(result.play.event) &&
  !hasOutMark(result.play.event)

/**
 * Open the checked list for an offered on-pitch button, or a hand-set
 * starting entry if there are no choices. Use the latest result only.
 */
export const onPitchOffer = (
  table: LikelyResults, result: RecordedResult, button: RunnerButton,
): Option.Option<OnPitchOffer<Inconsistency>> => {
  if (!asksOnPitch(result)) return Option.none()
  const { before, after, play } = result
  const buttons = runnerButtonsAfter(table, before, play.event, after, play)
  if (!Arr.some(buttons, (each) => each.button === button && each.onPitch)) {
    return Option.none()
  }
  const choices = onPitchChoices(table, before, play.event, button, play)
  return Option.some(Arr.isReadonlyArrayNonEmpty(choices) ? { choices }
    : { entry: startingEntry(table, before, play.event, Option.some(button),
      play) })
}

/**
 * Remove alongside parts, stated destinations, fielders and out marks
 * when the result was edited or has alongside parts or out marks.
 * Keep the other marks, including the missed-count divergence.
 */
export const plainResult = ({ record, play }: RecordedResult) => {
  const { event } = play
  const changed = !Equal.equals(record, play.ref.version) ||
    hasAlongside(event) || hasOutMark(event)
  return changed ? {
    ...event, alongside: Arr.empty(), runners: unstated,
    fielders: Arr.empty(), marks: HashSet.filter(event.marks, keepMark),
  } : event
}

const hitBatter = ({ play }: RecordedResult): boolean =>
  play.event.result === BatterResult.enums.HitByPitch

const hasAlongside = ({ alongside }: typeof BatterPlay.Type): boolean =>
  Arr.isReadonlyArrayNonEmpty(alongside)

const hasOutMark = ({ marks }: typeof BatterPlay.Type): boolean =>
  Arr.some(outMarks, (each) => HashSet.has(marks, each))

const keepMark = (each: PlayMark): boolean => !Arr.contains(outMarks, each)
