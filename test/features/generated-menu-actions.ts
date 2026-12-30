import { expect } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Result } from "effect"
import { Base, DestinationKind, PlateBase } from "../../src/domain/bases.ts"
import type { EffectiveEvent } from "../../src/domain/effective.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import { RetractionCause, type DeviceId, type EntryId } from "../../src/domain/ledger.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { ChoiceNotOffered, ResultChoice, ResultNotLatest } from "../../src/domain/result-menu.ts"
import { changeResult, joinOnPitch } from "../../src/features/change-result.ts"
import { atBatWentOn, keptAtPlate, mistypedLastPitch } from "../../src/features/result-pitches.ts"
import { step } from "../../src/features/step.ts"
import type { GameModel } from "../support/decision-model.ts"
import { pitch } from "../support/encoded.ts"
import { play, wildPitch } from "../support/plays.ts"
import { typed } from "../support/step.ts"
import { answersFor, batting, buttons, retired, safe } from "./click-fixtures.ts"
import {
  applied, correct, eventKind, matchesLatest, proposal, remove, resultKind, type MatchResult, type Trial,
} from "./generated-result-model.ts"
import { alongside } from "./on-pitch-fixtures.ts"

const c = ResultChoice.enums
const { First } = Base.enums
const answers = answersFor({})
const pitches = PitchOutcome.enums

export const drawnChoice = (
  model: GameModel, device: DeviceId, named: EntryId, choice: ResultChoice,
): Trial => {
  const latest = matchesLatest(model)
  const attempt = actualChoice(model, device, named, choice, latest)
  if (!latest?.play.versions.some((id) => id.counter === named.counter && id.device === named.device)) {
    return { attempt, expected: Result.fail(new ResultNotLatest({ named })), covered: "older or missing" }
  }
  if (!legal(latest, choice)) {
    return { attempt, expected: Result.fail(new ChoiceNotOffered({ named, choice })), covered: "choice unavailable" }
  }
  const events = edited(model, latest, choice)
  if (Result.isFailure(events)) {
    return { attempt, expected: Result.fail(events.failure), covered: "pitch refused" }
  }
  const { ref } = latest.play
  const [first, ...rest] = [...events.success, ...latest.following.map(({ event }) => event)]
  const entry = first ? correct(model, device, ref.version, first, ...rest)
    : remove(model, device, ref.entry, RetractionCause.enums.Scorer)
  return { attempt, expected: proposal(model.game.entries, entry),
    covered: `${latest.play.event.result}/${choice}` }
}

const legal = ({ play: { event } }: MatchResult, choice: ResultChoice): boolean => {
  if (choice === c.MistypedLastPitch) return true
  if (event.result === resultKind.HitByPitch) return choice === c.KeptAtPlate
  if (choice === c.JoinOnPitch) return event.alongside.length === 0
  return choice !== c.KeptAtPlate
}

const actualChoice = (
  { game }: GameModel, device: DeviceId, named: EntryId, choice: ResultChoice,
  latest: MatchResult | undefined,
) => {
  const { entries } = game
  switch (choice) {
    case c.MistypedLastPitch: return mistypedLastPitch(entries, device, named)
    case c.AtBatWentOn: return atBatWentOn(entries, device, named)
    case c.KeptAtPlate: return keptAtPlate(entries, device, named, pitches.Ball, Option.none())
    case c.ChangeResult: return Result.map(changeResult(entries, device, named, Option.none(),
      destinations(latest, false), answers), ({ decided, uncounted }) => {
      expect(uncounted).toEqual([])
      return decided
    })
    case c.JoinOnPitch: return Result.map(joinOnPitch(entries, device, named, buttons.WildPitch,
      destinations(latest, true), answers), ({ decided, uncounted }) => {
      expect(uncounted).toEqual([])
      return decided
    })
  }
}

const plain = ({ play: { event } }: MatchResult) => ({
  ...event, alongside: [],
})

const destinations = (latest: MatchResult | undefined, runnerButton: boolean) => {
  if (!latest) return batting(retired(First))
  const checked = step(latest.before, { ...latest.play, event: plain(latest) })
  if (Result.isFailure(checked) || Option.isNone(checked.success.resolution)) {
    return batting(retired(First))
  }
  const { outcomes } = checked.success.resolution.value.play
  const moves = Object.values(Base.enums).flatMap((base) => {
    const runner = outcomes[base]
    if (Option.isNone(runner)) return []
    const { destination } = runner.value
    if (Predicate.isTagged(destination, DestinationKind.enums.Reached)) return [safe(destination.base)]
    if (Predicate.isTagged(destination, DestinationKind.enums.Home)) return [safe(PlateBase.enums.HomePlate)]
    return expect.unreachable("the generator only leaves runners on bases")
  })
  const batter = latest.play.event.result === resultKind.Strikeout ? retired(First) : safe(First)
  return runnerButton ? alongside(batter, moves) : batting(batter, moves)
}

const edited = (model: GameModel, latest: MatchResult, choice: ResultChoice) => {
  const prefix = latest.preceding.map(({ event }) => event)
  const lastPitch = Option.getOrElse(Arr.findLastIndex(latest.preceding, ({ event, ref }) => {
    const row = model.played.rows.find((each) => each.event === ref)
    return Predicate.isTagged(event, eventKind.Pitch) && event.outcome !== pitches.NoPitch &&
      applied(row) && row.before.inning === latest.before.inning && row.before.half === latest.before.half
  }), () => -1)
  const cut = lastPitch < 0 ? prefix : prefix.slice(0, lastPitch)
  switch (choice) {
    case c.MistypedLastPitch: return Result.succeed(cut)
    case c.AtBatWentOn: return Result.succeed(prefix)
    case c.KeptAtPlate: return substitutePitch(model, latest, prefix, cut, lastPitch)
    case c.ChangeResult: return Result.succeed([...prefix, plain(latest)])
    case c.JoinOnPitch: return Result.succeed([...prefix, {
      ...latest.play.event, alongside: [typedPart()],
    }])
  }
}

const typedPart = () => {
  const event = typed(play(resultKind.Strikeout, "d1", { alongside: [wildPitch] }))
  if (!Predicate.isTagged(event, eventKind.BatterPlay) || !event.alongside[0]) {
    return expect.unreachable("missing wild pitch fixture")
  }
  return event.alongside[0]
}

const substitutePitch = (
  model: GameModel, latest: MatchResult, prefix: ReadonlyArray<GameEvent>,
  cut: ReadonlyArray<GameEvent>, lastPitch: number,
) => {
  if (!latest.before.plateAppearance.pitchRecorded) return Result.succeed(prefix)
  const previous = latest.preceding[lastPitch]
  const row = model.played.rows.find(({ event }) => event === previous?.ref)
  const state = applied(row) ? row.before : latest.before
  const identity = previous ?? latest.play
  const replacement: EffectiveEvent<GameEvent> = { ...identity, event: typed(pitch(pitches.Ball)) }
  const checked = step(state, replacement)
  if (Result.isFailure(checked)) return Result.fail({
    _tag: PitchActKind.enums.Refused, refusal: checked.failure,
  })
  const { plateAppearance } = checked.success.after
  if (plateAppearance.pending === PendingResult.enums.FourthBall) return Result.succeed([
    ...cut, replacement.event, typed(play(resultKind.Walk, plateAppearance.batter)),
  ])
  return Result.succeed([...cut, replacement.event])
}
