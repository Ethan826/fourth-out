import { assert, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Option, Predicate, Result } from "effect"
import type { UmpireCount } from "../../src/domain/divergence.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { PendingResult, type PitchOutcome } from "../../src/domain/pitch.ts"
import type { GameState } from "../../src/domain/state.ts"
import { decideRecord, decideUndo } from "../../src/features/decide.ts"
import { pitchActFor, resultOf } from "../../src/features/pitch-act.ts"
import { currentState } from "../../src/features/replay.ts"
import { step, type Inconsistency } from "../../src/features/step.ts"
import { A, end, opened, success } from "../support/decisions.ts"
import { pitch } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { after, at, view } from "../support/step.ts"
import { p } from "./click-act-fixtures.ts"
import { buttons, identity, results } from "./click-fixtures.ts"
import { clickDraw, generateClick } from "./click-generator.ts"
import { continued, effectivePitch, pitchKinds, ready, umpire } from "./pitch-act-fixtures.ts"

const pending = PendingResult.enums
const settles = [pending.FourthBall, pending.ThirdStrike, pending.PitchHitBatter]

const expectedOffer = (before: GameState, refusal: Inconsistency) => {
  const { count } = before.plateAppearance
  if (!Predicate.isTagged(refusal, "PitchAfterPlateAppearanceEnded") || Option.isNone(count)) {
    return Option.none()
  }
  const { balls, strikes } = count.value
  if (refusal.pending === pending.FourthBall) return Option.some(umpire(balls - 1, strikes))
  if (refusal.pending === pending.ThirdStrike) return Option.some(umpire(balls, strikes - 1))
  return Option.none()
}

const checkAct = (
  before: GameState, outcome: PitchOutcome, count: Option.Option<UmpireCount>,
  seen: Set<string>,
) => {
  const act = pitchActFor(before, pitch(outcome), count, identity)
  expect(pitchActFor(before, pitch(outcome), count, identity)).toEqual(act)
  const unmarked = effectivePitch(pitch(outcome))
  const first = step(before, unmarked)
  const offered = Result.isFailure(first) ? expectedOffer(before, first.failure) : Option.none()
  if (Result.isFailure(first) && Option.isNone(offered)) {
    expect(act).toEqual({ _tag: pitchKinds.Refused, refusal: first.failure })
    seen.add(pitchKinds.Refused)
    return
  }
  if (Result.isFailure(first) && Option.isSome(offered) && Option.isNone(count)) {
    expect(act).toEqual({ _tag: pitchKinds.UmpireCount, offered: offered.value })
    seen.add(pitchKinds.UmpireCount)
    return
  }
  const actualPitch = Result.isFailure(first) && Option.isSome(count)
    ? effectivePitch(continued(outcome, count.value)) : unmarked
  const afterPitch = success(step(before, actualPitch)).after
  const events = ready(act)
  expect(events[0]).toEqual(actualPitch)
  expect(events).toHaveLength(settles.some((each) => each === afterPitch.plateAppearance.pending) ? 2 : 1)
  after(before, ...events)
  const play = events[1]?.event
  expect(play).toEqual(Option.getOrUndefined(resultOf(before, actualPitch)))
  if (play !== undefined) {
    expect(play).toMatchObject({ _tag: GameEventKind.enums.BatterPlay })
    seen.add(play.result)
  }
}

it.effect("checks generated pitch acts against the step, including all automatic results, offers and refusals", () =>
  Effect.gen(function* () {
    const draws = yield* Arbitrary.sampleEffect(clickDraw, { count: 5, seed: 404 })
    const seen = new Set<string>()
    const prefixes = [
      [p.Ball, p.Ball, p.Ball],
      [p.CalledStrike, p.CalledStrike],
      [p.InPlay],
      [p.HitBatter],
      [p.CalledStrike, p.Ball, p.Ball, p.Ball, p.Ball],
      [p.Ball, p.CalledStrike, p.CalledStrike, p.CalledStrike],
    ]
    for (const draw of draws) {
      const { state } = generateClick(buttons.Single, draw)
      for (const outcomes of prefixes) {
        const before = after(state, ...outcomes.map((outcome, index) => at(`${String(index + 2)}@A#0`, pitch(outcome))))
        const supplied = Option.some(umpire(draw.mask % 4, draw.outs))
        for (const outcome of Object.values(p)) {
          checkAct(before, outcome, Option.none(), seen)
          checkAct(before, outcome, supplied, seen)
        }
      }
    }
    expect(seen).toEqual(new Set([
      results.Walk, results.IntentionalWalk, results.Strikeout, results.HitByPitch,
      pitchKinds.UmpireCount, pitchKinds.Refused,
    ]))
  }))

it("records four pitches as four ledger acts and undoes the fourth ball with its walk", () => {
  const start = opened()
  const initial = success(currentState(start.replay))
  let recorded = start
  const ledger = [start.entry]
  for (const counter of [2, 3, 4, 5]) {
    const id = ref(`${String(counter)}@A`)
    const before = success(currentState(recorded.replay))
    const events = ready(pitchActFor(before, pitch(p.Ball), Option.none(), {
      ref: { entry: id, version: id, item: 0 }, versions: [id],
    }))
    recorded = success(decideRecord(ledger, A, {
      place: end,
      events: [events[0].event, ...events.slice(1).map(({ event }) => event)],
    }))
    expect(recorded.entry.id).toEqual(id)
    expect(events).toHaveLength(counter === 5 ? 2 : 1)
    ledger.push(recorded.entry)
  }
  expect(ledger).toHaveLength(5)
  const walked = success(currentState(recorded.replay))
  expect(walked.plateAppearance.batter).not.toEqual(initial.plateAppearance.batter)
  for (const [target, count] of [[ref("5@A"), "3-0"], [ref("4@A"), "2-0"]] as const) {
    const undo = success(decideUndo(ledger, A))
    assert(Predicate.isTagged(undo.entry.act, EntryKind.enums.Retract))
    expect(undo.entry.act.target).toEqual(target)
    expect(view(success(currentState(undo.replay)))).toMatchObject({
      due: initial.plateAppearance.batter, count, bases: "- - -",
    })
    ledger.push(undo.entry)
  }
})
