import { Array as Arr, Chunk, Iterable, Option, Record as Rec, Result,
  String as Str } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { Untranslated } from "./problem.ts"
import { counted, emptyTally, type Counted } from "./tally.ts"

type Pitches = Result.Result<Array<GameEvent>, Untranslated>
interface PitchReading {
  readonly events: Chunk.Chunk<GameEvent>
  readonly catcherBlocked: boolean
  readonly runnerGoing: boolean
  readonly byCatcher: boolean
}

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
const beforeThrow = />(?=\+?[123])/gu
const emptyReading: PitchReading = {
  events: Chunk.empty(), catcherBlocked: false, runnerGoing: false,
  byCatcher: false,
}

/** Decodes only the additional pitch items in a growing sequence (R8). */
export const newPitches = (
  previous: string, current: string,
): Counted<Pitches> => {
  const before = Str.replaceAll(previous, ".", Str.empty)
  const after = Str.replaceAll(current, ".", Str.empty)
  if (Str.isEmpty(after)) return counted(Result.succeed(Arr.empty()))
  if (!Str.startsWith(after, before)) {
    return counted(Result.fail(new Untranslated({ detail: "pitchPrefix" })))
  }
  return pitchItems(Str.slice(after, Str.length(before)))
}

/** Decodes pitches and their preceding markers (design 7.2 and 7.3). */
export const pitchItems = (sequence: string): Counted<Pitches> => {
  const cleaned = Str.replaceAll(sequence, beforeThrow, Str.empty)
  const removed = Str.length(sequence) - Str.length(cleaned)
  const tally = removed > 0 ? { runnerGoingBeforeThrow: removed } : emptyTally
  const reading = Iterable.reduce(cleaned,
    Result.succeed(emptyReading), readNext)
  return counted(Result.flatMap(reading, finishReading), tally)
}

const readNext = (
  previous: Result.Result<PitchReading, Untranslated>, character: string,
): Result.Result<PitchReading, Untranslated> =>
  Result.flatMap(previous, (reading) => readCharacter(reading, character))

const finishReading = (reading: PitchReading): Pitches => {
  if (reading.catcherBlocked || reading.runnerGoing) {
    return Result.fail(new Untranslated({ detail: "danglingPitchMarker" }))
  }
  return Result.succeed(Arr.fromIterable(reading.events))
}

const readCharacter = (
  reading: PitchReading, character: string,
): Result.Result<PitchReading, Untranslated> => {
  const outcome = Rec.get(letters, character)
  if (Option.isSome(outcome)) {
    return Result.succeed(addPitch(reading, outcome.value))
  }
  const base = Rec.get(bases, character)
  if (Option.isSome(base)) return Result.succeed(addThrow(reading, base.value))
  return readMarker(reading, character)
}

const addPitch = (
  reading: PitchReading, outcome: PitchOutcome,
): PitchReading => {
  const { catcherBlocked, runnerGoing } = reading
  const events = Chunk.append(reading.events, {
    _tag: GameEventKind.enums.Pitch, outcome, catcherBlocked, runnerGoing,
    divergence: Option.none(),
  })
  return { ...reading, events, catcherBlocked: false, runnerGoing: false }
}

const addThrow = (reading: PitchReading, base: Base): PitchReading => ({
  ...reading, byCatcher: false, events: Chunk.append(reading.events, {
    _tag: GameEventKind.enums.PickoffThrow, base, byCatcher: reading.byCatcher,
  }),
})

const readMarker = (
  reading: PitchReading, character: string,
): Result.Result<PitchReading, Untranslated> => {
  if (character === "*") {
    return Result.succeed({ ...reading, catcherBlocked: true })
  }
  if (character === ">") {
    return Result.succeed({ ...reading, runnerGoing: true })
  }
  if (character === "+") return Result.succeed({ ...reading, byCatcher: true })
  if (Str.includes(".!?#-", character)) return Result.succeed(reading)
  return Result.fail(new Untranslated({ detail: `pitch:${character}` }))
}
