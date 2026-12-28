import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Option, Predicate } from "effect"
import type { RunnerOrigin } from "../../src/domain/bases.ts"
import type { ClickButton } from "../../src/domain/click-button.ts"
import type { ClickAnswers, ClickFact, ParticipantAnswers } from "../../src/domain/click-play.ts"
import type { LikelyPlace } from "../../src/domain/likely-results.ts"
import type { GeneratedClick } from "./click-generator.ts"
import { B, H, buttons, f, facts, kinds } from "./click-fixtures.ts"
import {
  asks, asksMain, cases, decide, empty, fieldFacts, origins, respond,
  verifyAccepted, withParticipant, type Decision,
} from "./click-property-support.ts"

const exactAwards = new Set<ClickButton>([
  buttons.HomeRun, buttons.GroundRuleDouble, buttons.HitByPitch,
  buttons.IntentionalWalkSignaled, buttons.CatchersInterference,
])

const collisionFor = (fixture: GeneratedClick): Option.Option<GeneratedClick> =>
  Option.gen(function* () {
    const { state, entry, click } = fixture
    if (state.outs !== 0 || Option.isNone(entry.batter) ||
      exactAwards.has(click.button)) return yield* Option.none()
    const safe = fixture.people.filter(([, place]) => !place.retired)
    const eligibleBase = ([origin, place]: readonly [RunnerOrigin, LikelyPlace]) =>
      place.base !== H && (click.button !== buttons.Walk || origin !== B)
    const [standing, base] = yield* Arr.findFirst(safe, eligibleBase)
    // The walk's live-ball award lets the batter advance to the runner.
    const [moving] = yield* Arr.findFirst(safe, ([origin]) => origin !== standing)
    const change = (origin: RunnerOrigin, place: LikelyPlace) =>
      origin === moving ? { ...place, base: base.base } : place
    const runners = fixture.people.flatMap(([origin, place]) =>
      origin === B ? [] : [change(origin, place)])
    const batter = Option.map(entry.batter, (place) => change(B, place))
    return { ...fixture, entry: { ...entry, batter, runners } }
  })

it.effect("sharing a base on a generated play is refused as a collision or a passed runner", () =>
  Effect.gen(function* () {
    const fixtures = yield* cases
    let checked = 0
    for (const fixture of fixtures) {
      const collision = collisionFor(fixture)
      if (Option.isNone(collision)) continue
      verifyAccepted(fixture, decide(fixture, respond(fieldFacts(decide(fixture)))))
      const result = decide(collision.value)
      assert(Predicate.isTagged(result, kinds.Refused))
      expect(Predicate.isTagged(result.refusal, "RunnersOnOneBase") ||
        Predicate.isTagged(result.refusal, "RunnerPassed")).toBe(true)
      checked += 1
    }
    expect(checked).toBeGreaterThan(0)
  }))

const unusedAnswers = (pending: ReadonlyArray<ClickFact>, after: Decision) => {
  const main = asksMain(pending) ? [] :
    [(answers: ClickAnswers) => ({ ...answers, mainError: Option.some([f.Pitcher]) })]
  return [...main, ...origins.flatMap((origin) => {
    const putout = asks(pending, origin, facts.Out) ? [] :
      [(each: ParticipantAnswers) => ({ ...each, outFielders: Option.some([f.Pitcher]) })]
    const error = asks(pending, origin, facts.Error) ? [] :
      [(each: ParticipantAnswers) => ({ ...each, errorFielders: Option.some([f.RightField]) })]
    const force = Predicate.isTagged(after, kinds.Force) && after.origin === origin ? [] :
      [(each: ParticipantAnswers) => ({ ...each, forceHeld: Option.some(false) })]
    return [...putout, ...error, ...force].map((change) => (answers: ClickAnswers) =>
      withParticipant(answers, origin, change))
  })]
}

it.effect("answers to unasked questions leave both the request and event equal", () =>
  Effect.gen(function* () {
    const fixtures = yield* cases
    for (const [index, fixture] of fixtures.entries()) {
      const before = decide(fixture)
      const pending = fieldFacts(before)
      const answered = respond(pending)
      const after = decide(fixture, answered)
      const candidates = unusedAnswers(pending, after)
      const unused = Arr.get(candidates, index % candidates.length)
      assert(Option.isSome(unused))
      expect(decide(fixture, unused.value(empty))).toEqual(before)
      expect(decide(fixture, unused.value(answered))).toEqual(after)
    }
  }))
