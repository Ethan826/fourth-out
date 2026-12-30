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

/**
 * “Backing out”, December 29 addition. List menu actions in display
 * order. A hit batter offers mistyped pitch and kept at the plate.
 * A strikeout or walk offers mistyped pitch, went on and something else.
 */
export const choicesOn = (
  result: RecordedResult,
): ReadonlyArray<ResultChoice> =>
  hitBatter(result) ? [choice.MistypedLastPitch, choice.KeptAtPlate]
    : [choice.MistypedLastPitch, choice.AtBatWentOn, choice.ChangeResult]

/**
 * “The play”, runner timing after a result. Use only the latest result.
 * Ask after a strikeout, walk or pitched intentional walk without an
 * alongside part or any of the five out marks.
 */
export const asksOnPitch = (result: RecordedResult): boolean =>
  !hitBatter(result) && !hasAlongside(result.play.event) &&
  !hasOutMark(result.play.event)

/**
 * “The play”, runner timing after a result. Return none when the
 * question is closed or the button is unavailable on that pitch.
 * Otherwise give its checked list, or its hand-set start when the
 * list is empty. Both carry over a batter already safe.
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
 * “Backing out”, December 29 addition. For a correction in force or a
 * play with alongside parts or out marks, clear its alongside parts,
 * stated outcomes, fielders and out marks. Keep other marks and the
 * missed-count divergence. Otherwise return the recorded play, so an
 * unedited K23 retains its fielders.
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
