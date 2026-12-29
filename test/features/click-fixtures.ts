import { assert, expect } from "@effect/vitest"
import { Array as Arr, HashMap, Option, Predicate, Result } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { ClickButton } from "../../src/domain/click-button.ts"
import { ClickEntryKind, ClickFactKind, ClickResultKind, type ClickAnswers, type ClickEntry,
  type ParticipantAnswers } from
  "../../src/domain/click-play.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import type { LikelyPlace } from "../../src/domain/likely-results.ts"
import { BattedBallType, BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import { playFor } from "../../src/features/click-play.ts"
import { step } from "../../src/features/step.ts"
import { batterPlay, credit, type EncodedBatterPlay } from "../support/encoded.ts"
import { at, eventRef, seeded } from "../support/step.ts"

export const { First, Second, Third } = Base.enums
export const H = PlateBase.enums.HomePlate
export const B = RunnerOrigin.enums.Batter
export const f = FieldingPosition.enums
export const buttons = ClickButton.enums
export const kinds = ClickResultKind.enums
export const facts = ClickFactKind.enums
export const marks = PlayMark.enums
export const results = BatterResult.enums
export const balls = BattedBallType.enums

const reference = "18@A#2 (21@A)"
export const identity = {
  ref: eventRef(reference),
  versions: Arr.make(eventRef(reference).entry, eventRef(reference).version),
}

export const safe = (base: PlateBase, onError = false): LikelyPlace =>
  ({ base, retired: false, onError })
export const retired = (base: PlateBase, onError = false): LikelyPlace =>
  ({ base, retired: true, onError })

export const batting = (
  batter: LikelyPlace, runners: ReadonlyArray<LikelyPlace> = [],
  outOrder: ReadonlyArray<RunnerOrigin> = [],
): ClickEntry => ({
  _tag: ClickEntryKind.enums.Table,
  batter: Option.some(batter), runners, outOrder, partBases: Option.none(),
})

export const running = (
  runners: ReadonlyArray<LikelyPlace>, bases: ReadonlyArray<PlateBase> = [],
): ClickEntry => ({
  _tag: ClickEntryKind.enums.Table,
  batter: Option.none(), runners, outOrder: [], partBases: Option.some(bases),
})

export const manual = (entry: ClickEntry, outOrder = entry.outOrder): ClickEntry =>
  ({ ...entry, outOrder, _tag: ClickEntryKind.enums.HandSet })

interface FixtureParticipant {
  readonly outFielders?: ReadonlyArray<FieldingPosition>
  readonly errorFielders?: ReadonlyArray<FieldingPosition>
  readonly forceHeld?: boolean
}

interface FixtureAnswers {
  readonly mainError?: ReadonlyArray<FieldingPosition>
  readonly byOrigin?: Readonly<Partial<Record<RunnerOrigin, FixtureParticipant>>>
}

/** Convert the fixture's answers to the input shared by both click functions. */
export const answersFor = (
  { mainError, byOrigin }: FixtureAnswers,
): ClickAnswers => ({
  shortCount: Option.none(),
  umpireCount: Option.none(),
  mainError: Option.fromUndefinedOr(mainError),
  byOrigin: Option.map(Option.fromUndefinedOr(byOrigin), (answers) =>
    HashMap.fromIterable(Arr.getSomes([B, First, Second, Third].map((origin) =>
      participantAt(answers, origin))))),
})

const participantAt = (
  answers: NonNullable<FixtureAnswers["byOrigin"]>, origin: RunnerOrigin,
): Option.Option<readonly [RunnerOrigin, ParticipantAnswers]> =>
  Option.map(Option.fromUndefinedOr(answers[origin]), (each) => [origin, {
    outFielders: Option.fromUndefinedOr(each.outFielders),
    errorFielders: Option.fromUndefinedOr(each.errorFielders),
    forceHeld: Option.fromUndefinedOr(each.forceHeld),
  }])

export const click = (
  state: GameState, button: ClickButton, fielders: ReadonlyArray<FieldingPosition>,
  entry: ClickEntry, answers: FixtureAnswers = {},
) => playFor(state, { button, fielders }, entry, answersFor(answers), identity)

const baseRunners = { [First]: "v6", [Second]: "v7", [Third]: "v8" }
export const onFirst = (outs = 0) => seeded({ outs, bases: { [First]: "v6" } })
export const firstAndThird = (outs = 0) =>
  seeded({ outs, bases: { [First]: "v6", [Third]: "v8" } })
export const loaded = (outs = 0) => seeded({ outs, bases: baseRunners })

export const expectedBatter = (
  state: GameState, result: BatterResult, more: Partial<EncodedBatterPlay>,
) => batterPlay(result, state.plateAppearance.batter, more)

export const fielded = (
  state: GameState, type: BattedBallType, more: Partial<EncodedBatterPlay>,
) => expectedBatter(state, results.FieldedOut, { battedBall: { type }, ...more })

export const errorCredit = (
  charged: FieldingPosition, ...assists: ReadonlyArray<FieldingPosition>
): ReturnType<typeof credit> => {
  const handlers = [...assists.map((position) => ({ position, madeError: false })),
    { position: charged, madeError: true }]
  const [first, ...rest] = handlers
  assert(first !== undefined)
  return { handlers: [first, ...rest], throwingError: false }
}

export const expectEvent = (
  state: GameState, decision: ReturnType<typeof click>, event: EncodedGameEvent,
  counted: ReadonlyArray<RunnerOrigin> = [], uncounted: ReadonlyArray<RunnerOrigin> = [],
) => {
  const expected = { ...at(reference, event), ...identity }
  expect(decision).toEqual({ _tag: kinds.Ready, play: expected, uncounted })
  assert(Predicate.isTagged(decision, kinds.Ready))
  const applied = step(state, decision.play)
  assert(Result.isSuccess(applied))
  const resolution = applied.success.resolution
  assert(Option.isSome(resolution))
  const { outcomes } = resolution.value.play
  const scored = [Third, Second, First, B].filter((origin) =>
    Option.exists(outcomes[origin], ({ destination }) =>
      Predicate.isTagged(destination, DestinationKind.enums.Home) && destination.counted))
  expect(scored).toEqual(counted)
  return applied.success
}
