// Short builders of encoded pitches, parts, runner plays and batter plays
// for the step's tests, each written with the vocabularies' constants.
import { Base, PlateBase } from "../../src/domain/bases.ts"
import {
  GameEventKind,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import {
  BatterResult,
  RunnerPlayKind,
  RunnerPlayTiming,
} from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  batterPlay,
  pitch,
  runnerPlay,
  type EncodedBatterPlay,
  type EncodedOutcome,
  type EncodedPart,
  type EncodedRunnerPlay,
} from "./encoded.ts"

export { home, out, reached } from "./encoded.ts"

/** A base a steal is toward. */
type Toward =
  | typeof Base.enums.Second
  | typeof Base.enums.Third
  | typeof PlateBase.enums.HomePlate

/** The parts of a runner play, at least one. */
type Parts = readonly [EncodedPart, ...Array<EncodedPart>]

/** A stolen base toward `base`. */
export const stolenBase = (base: Toward): EncodedPart => ({
  _tag: RunnerPlayKind.enums.StolenBase,
  base,
  fielders: [],
})

/** A caught stealing toward `base`, catcher to the fielder there. */
export const caughtStealing = (base: Toward): EncodedPart => ({
  _tag: RunnerPlayKind.enums.CaughtStealing,
  base,
  fielders: [FieldingPosition.enums.Catcher, FieldingPosition.enums.Shortstop],
})

/** A pickoff caught stealing toward `base`. */
export const pickoffCaughtStealing = (base: Toward): EncodedPart => ({
  _tag: RunnerPlayKind.enums.PickoffCaughtStealing,
  base,
  fielders: [FieldingPosition.enums.Pitcher, FieldingPosition.enums.Shortstop],
})

/** A pickoff at `base`. */
export const pickoff = (base: Base): EncodedPart => ({
  _tag: RunnerPlayKind.enums.Pickoff,
  base,
  fielders: [FieldingPosition.enums.Pitcher, FieldingPosition.enums.FirstBase],
})

/** A balk. */
export const balk: EncodedPart = {
  _tag: RunnerPlayKind.enums.Balk,
  fielders: [],
}

/** A wild pitch. */
export const wildPitch: EncodedPart = {
  _tag: RunnerPlayKind.enums.WildPitch,
  fielders: [],
}

/** A passed ball. */
export const passedBall: EncodedPart = {
  _tag: RunnerPlayKind.enums.PassedBall,
  fielders: [],
}

/** Defensive indifference. */
export const indifference: EncodedPart = {
  _tag: RunnerPlayKind.enums.DefensiveIndifference,
  fielders: [],
}

/** An other advance. */
export const otherAdvance: EncodedPart = {
  _tag: RunnerPlayKind.enums.OtherAdvance,
  fielders: [],
}

/** A pitch of `outcome`. */
export const thrown = (outcome: PitchOutcome): EncodedGameEvent =>
  pitch(outcome)

/** A ball. */
export const ball = pitch(PitchOutcome.enums.Ball)

/** A called strike. */
export const strike = pitch(PitchOutcome.enums.CalledStrike)

/** A foul. */
export const foul = pitch(PitchOutcome.enums.Foul)

/** A runner play on the pitch before it. */
export const onPitch = (
  parts: Parts,
  runners: EncodedRunnerPlay["runners"] = {},
): EncodedRunnerPlay =>
  runnerPlay(parts, RunnerPlayTiming.enums.OnPitch, runners)

/** A runner play between pitches. */
export const between = (
  parts: Parts,
  runners: EncodedRunnerPlay["runners"] = {},
): EncodedRunnerPlay =>
  runnerPlay(parts, RunnerPlayTiming.enums.BetweenPitches, runners)

/** A batter play by `batter`, with what `more` adds. */
export const play = (
  result: BatterResult,
  batter: string,
  more: Partial<EncodedBatterPlay> = {},
) => batterPlay(result, batter, more)

/** A walk by `batter`. */
export const walk = (batter: string, more: Partial<EncodedBatterPlay> = {}) =>
  batterPlay(BatterResult.enums.Walk, batter, more)

/** A strikeout of `batter`. */
export const strikeout = (
  batter: string,
  more: Partial<EncodedBatterPlay> = {},
) => batterPlay(BatterResult.enums.Strikeout, batter, more)

/** An outcome with one group of credits: the pitcher, and the flags given. */
const pitcherCredited = (
  outcome: EncodedOutcome,
  madeError: boolean,
  throwing: boolean,
): EncodedOutcome => ({
  ...outcome,
  credits: [
    {
      handlers: [{ position: FieldingPosition.enums.Pitcher, madeError }],
      throwingError: throwing,
    },
  ],
})

/** An outcome with a throwing error charged on it, Retrosheet `(E1/TH)`. */
export const withError = (outcome: EncodedOutcome): EncodedOutcome =>
  pitcherCredited(outcome, true, true)

/** An outcome whose only error is the pitcher's as a handler, `(E1)`. */
export const handlerError = (outcome: EncodedOutcome): EncodedOutcome =>
  pitcherCredited(outcome, true, false)

/** An outcome whose only error is the group's throwing error. */
export const throwingError = (outcome: EncodedOutcome): EncodedOutcome =>
  pitcherCredited(outcome, false, true)

/** An outcome caused by a wild pitch, Retrosheet `(WP)`. */
export const byWildPitch = (outcome: EncodedOutcome): EncodedOutcome => ({
  ...outcome,
  cause: wildPitch,
})

/** An observed count. */
export const observed = (balls: number, strikes: number): EncodedGameEvent => ({
  _tag: GameEventKind.enums.ObservedCount,
  balls,
  strikes,
})

/** A pickoff throw to `base`. */
export const throwTo = (base: Base): EncodedGameEvent => ({
  _tag: GameEventKind.enums.PickoffThrow,
  base,
  byCatcher: false,
})

/** A comment. */
export const comment = (text: string): EncodedGameEvent => ({
  _tag: GameEventKind.enums.Comment,
  text,
})

/** A responsibility override. */
export const override = (base: Base, pitcher: string): EncodedGameEvent => ({
  _tag: GameEventKind.enums.ResponsibilityOverride,
  base,
  responsiblePitcher: pitcher,
})
