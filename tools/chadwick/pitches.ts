import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { count, type Counts, Untranslated } from "./problem.ts"

const outcomes = PitchOutcome.enums
const letters: Readonly<Record<string, PitchOutcome>> = {
  A: outcomes.AutomaticStrike,
  B: outcomes.Ball,
  C: outcomes.CalledStrike,
  F: outcomes.Foul,
  H: outcomes.HitBatter,
  I: outcomes.IntentionalBall,
  K: outcomes.StrikeOfUnknownType,
  L: outcomes.FoulBunt,
  M: outcomes.MissedBunt,
  N: outcomes.NoPitch,
  O: outcomes.FoulTipOnBunt,
  P: outcomes.Pitchout,
  Q: outcomes.SwingingOnPitchout,
  R: outcomes.FoulOnPitchout,
  S: outcomes.SwingingStrike,
  T: outcomes.FoulTip,
  U: outcomes.Unknown,
  V: outcomes.AutomaticBall,
  X: outcomes.InPlay,
  Y: outcomes.InPlayOnPitchout,
}
const bases: Readonly<Record<string, Base>> = {
  "1": Base.enums.First, "2": Base.enums.Second, "3": Base.enums.Third,
}

/** Decodes only the additional pitch items in a growing sequence (R8). */
export const newPitches = (
  previous: string, current: string, counts: Counts = {},
): Result.Result<Array<GameEvent>, Untranslated> => {
  const before = previous.replaceAll(".", "")
  const after = current.replaceAll(".", "")
  if (after === "") return Result.succeed([])
  if (!after.startsWith(before)) {
    return Result.fail(new Untranslated({ detail: "pitchPrefix" }))
  }
  return pitchItems(after.slice(before.length), counts)
}

/** Decodes pitches and their preceding markers (design 7.2 and 7.3). */
export const pitchItems = (
  sequence: string, counts: Counts = {},
): Result.Result<Array<GameEvent>, Untranslated> => {
  const events: Array<GameEvent> = []
  let catcherBlocked = false
  let runnerGoing = false
  let byCatcher = false
  const cleaned = sequence.replace(/>(?=\+?[123])/gu, () => {
    count(counts, "runnerGoingBeforeThrow")
    return ""
  })
  for (const character of cleaned) {
    const outcome = letters[character]
    const base = bases[character]
    if (outcome !== undefined) {
      events.push({ _tag: GameEventKind.enums.Pitch, outcome,
        catcherBlocked, runnerGoing, divergence: Option.none() })
      catcherBlocked = false
      runnerGoing = false
    } else if (base !== undefined) {
      events.push({ _tag: GameEventKind.enums.PickoffThrow, base, byCatcher })
      byCatcher = false
    } else if (character === "*") catcherBlocked = true
    else if (character === ">") runnerGoing = true
    else if (character === "+") byCatcher = true
    else if (!".!?#-".includes(character)) {
      return Result.fail(new Untranslated({ detail: "pitch:" + character }))
    }
  }
  if (catcherBlocked || runnerGoing) {
    return Result.fail(new Untranslated({ detail: "danglingPitchMarker" }))
  }
  return Result.succeed(events)
}
