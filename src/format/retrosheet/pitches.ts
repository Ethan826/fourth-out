import { Array as Arr, Match, Result } from "effect"
import { GameEventKind } from "../../domain/events.ts"
import { PitchMarker, type PitchSequenceItem } from "../../domain/export.ts"
import { PitchOutcome } from "../../domain/pitch.ts"
import { baseDigits } from "./digits.ts"
import type { Written } from "./errors.ts"

const outcomes = PitchOutcome.enums
const letters: Readonly<Record<PitchOutcome, string>> = {
  [outcomes.AutomaticStrike]: "A",
  [outcomes.Ball]: "B",
  [outcomes.CalledStrike]: "C",
  [outcomes.Foul]: "F",
  [outcomes.HitBatter]: "H",
  [outcomes.IntentionalBall]: "I",
  [outcomes.StrikeOfUnknownType]: "K",
  [outcomes.FoulBunt]: "L",
  [outcomes.MissedBunt]: "M",
  [outcomes.NoPitch]: "N",
  [outcomes.FoulTipOnBunt]: "O",
  [outcomes.Pitchout]: "P",
  [outcomes.SwingingOnPitchout]: "Q",
  [outcomes.FoulOnPitchout]: "R",
  [outcomes.SwingingStrike]: "S",
  [outcomes.FoulTip]: "T",
  [outcomes.Unknown]: "U",
  [outcomes.AutomaticBall]: "V",
  [outcomes.InPlay]: "X",
  [outcomes.InPlayOnPitchout]: "Y",
}

/** Write one sequence item with its preceding marks (T09a ruling 3). */
const writeItem = (item: PitchSequenceItem): string =>
  Match.valueTags(item, {
    [GameEventKind.enums.Pitch]: (pitch) =>
      (pitch.catcherBlocked ? "*" : "") +
      (pitch.runnerGoing ? ">" : "") + letters[pitch.outcome],
    [GameEventKind.enums.PickoffThrow]: (pickoff) =>
      (pickoff.byCatcher ? "+" : "") + baseDigits[pickoff.base],
    [PitchMarker.enums.RunnerPlay]: () => ".",
  })

/** Encode the supplied pitches and markers, including an empty sequence. */
export const encodePitches = (
  items: ReadonlyArray<PitchSequenceItem>,
): Written => Result.succeed(Arr.join(Arr.map(items, writeItem), ""))
