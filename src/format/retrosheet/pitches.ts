import { Array as Arr, Boolean, Match, Result, String } from "effect"
import { constant } from "effect/Function"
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

const blockedMark = { onTrue: constant("*"), onFalse: constant(String.empty) }
const goingMark = { onTrue: constant(">"), onFalse: constant(String.empty) }
const catcherMark = { onTrue: constant("+"), onFalse: constant(String.empty) }

/** Write one sequence item with its preceding marks (T09a ruling 3). */
const writeItem = (item: PitchSequenceItem): string =>
  Match.valueTags(item, {
    [GameEventKind.enums.Pitch]: (pitch) =>
      String.ReducerConcat.combineAll([
        Boolean.match(pitch.catcherBlocked, blockedMark),
        Boolean.match(pitch.runnerGoing, goingMark),
        letters[pitch.outcome],
      ]),
    [GameEventKind.enums.PickoffThrow]: (pickoff) =>
      String.ReducerConcat.combineAll([
        Boolean.match(pickoff.byCatcher, catcherMark),
        baseDigits[pickoff.base],
      ]),
    [PitchMarker.enums.RunnerPlay]: () => ".",
  })

/** Encode the supplied pitches and markers, including an empty sequence. */
export const encodePitches = (
  items: ReadonlyArray<PitchSequenceItem>,
): Written =>
  Result.succeed(String.ReducerConcat.combineAll(Arr.map(items, writeItem)))
