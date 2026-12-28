import { assert, expect, it } from "@effect/vitest"
import { Arbitrary, Array as Arr, Effect, HashMap, Option, Predicate, Result } from "effect"
import { DestinationKind, type RunnerOrigin } from "../../src/domain/bases.ts"
import { ClickEntryKind, type ClickAnswers, type ClickFact, type ParticipantAnswers } from
  "../../src/domain/click-play.ts"
import { Team } from "../../src/domain/game.ts"
import type { LikelyPlace } from "../../src/domain/likely-results.ts"
import type { ResolvedOutcomes } from "../../src/domain/resolution.ts"
import { playFor } from "../../src/features/click-play.ts"
import { step } from "../../src/features/step.ts"
import {
  allButtons, clickDraw, generateClick, generateTimingClicks, rank, type GeneratedClick,
} from "./click-generator.ts"
import { B, First, H, Second, Third, errorCredit, f, facts, identity, kinds } from "./click-fixtures.ts"

const origins = [B, First, Second, Third]
const noAnswer: ParticipantAnswers = {
  outFielders: Option.none(), errorFielders: Option.none(), forceHeld: Option.none(),
}
const empty: ClickAnswers = { mainError: Option.none(), byOrigin: Option.none() }
const askedOut = Option.some([f.Catcher, f.Shortstop])
const askedError = Option.some([f.CenterField, f.ThirdBase])
const sample = Arbitrary.sampleEffect(clickDraw, { count: allButtons.length * 16, seed: 2361 })
const cases = Effect.map(sample, (draws) => [...draws.flatMap((draw, index) =>
  Arr.fromOption(Arr.get(allButtons, index % allButtons.length))
    .map((button) => generateClick(button, draw))),
  ...draws.slice(0, 4).flatMap(generateTimingClicks)])

const decide = ({ state, click, entry }: GeneratedClick, answers = empty) =>
  playFor(state, click, entry, answers, identity)

type Decision = ReturnType<typeof decide>
type OutOrder = ReadonlyArray<RunnerOrigin>

const handSet = (fixture: GeneratedClick) =>
  Predicate.isTagged(fixture.entry, ClickEntryKind.enums.HandSet)
const crosses = (place: LikelyPlace) => !place.retired && place.base === H
const endedHalf = ({ state, people }: GeneratedClick) =>
  state.outs + people.filter(([, place]) => place.retired).length === 3

const fieldFacts = (decision: Decision) =>
  Predicate.isTagged(decision, kinds.Missing) ? decision.facts : Arr.empty<ClickFact>()

const asksMain = (pending: ReadonlyArray<ClickFact>) =>
  pending.some(Predicate.isTagged(facts.MainError))

const asks = (pending: ReadonlyArray<ClickFact>, origin: RunnerOrigin, kind: typeof facts.Out | typeof facts.Error) =>
  pending.some((fact) => Predicate.isTagged(fact, kind) && fact.origin === origin)

const withParticipant = (
  answers: ClickAnswers, origin: RunnerOrigin, change: (each: ParticipantAnswers) => ParticipantAnswers,
): ClickAnswers => {
  const map = Option.getOrElse(answers.byOrigin, () => HashMap.empty<RunnerOrigin, ParticipantAnswers>())
  const current = Option.getOrElse(HashMap.get(map, origin), () => noAnswer)
  return { ...answers, byOrigin: Option.some(HashMap.set(map, origin, change(current))) }
}

const respond = (pending: ReadonlyArray<ClickFact>): ClickAnswers =>
  origins.reduce<ClickAnswers>((answers, origin) => {
    const out = asks(pending, origin, facts.Out)
    const error = asks(pending, origin, facts.Error)
    if (!out && !error) return answers
    return withParticipant(answers, origin, (each) => ({
      ...each, outFielders: out ? askedOut : Option.none(),
      errorFielders: error ? askedError : Option.none(),
    }))
  }, { ...empty, mainError: asksMain(pending) ? Option.some([f.Shortstop]) : Option.none() })

const verifyAccepted = (fixture: GeneratedClick, decision: Decision) => {
  assert(Predicate.isTagged(decision, kinds.Ready),
    JSON.stringify({ button: fixture.click.button, people: fixture.people, decision }))
  const applied = step(fixture.state, decision.play)
  assert(Result.isSuccess(applied))
  assert(Option.isSome(applied.success.resolution))
  return { outcomes: applied.success.resolution.value.play.outcomes,
    score: applied.success.after.score, uncounted: decision.uncounted }
}

const checkPlace = (outcomes: ResolvedOutcomes, origin: RunnerOrigin, place: LikelyPlace) => {
  const actual = outcomes[origin]
  assert(Option.isSome(actual))
  const { destination, stated } = actual.value
  if (place.retired) expect(destination).toEqual({ _tag: DestinationKind.enums.Out, at: place.base })
  else if (place.base === H) expect(Predicate.isTagged(destination, DestinationKind.enums.Home)).toBe(true)
  else expect(destination).toEqual({ _tag: DestinationKind.enums.Reached, base: place.base })
  if (place.onError) {
    assert(Option.isSome(stated))
    expect(stated.value.credits).toContainEqual(errorCredit(f.ThirdBase, f.CenterField))
  }
}

const outOrderOf = ({ entry, people }: GeneratedClick): OutOrder =>
  Arr.dedupe([...entry.outOrder, ...people.filter(([, place]) => place.retired)
    .map(([origin]) => origin).reverse()])

const crossingOrderOf = ({ people }: GeneratedClick) =>
  people.filter(([, place]) => crosses(place)).map(([origin]) => origin).reverse()

const forcedThird = (fixture: GeneratedClick, outs: OutOrder): Option.Option<RunnerOrigin> =>
  Option.filter(Arr.last(outs), (last) => {
    if (Option.isNone(fixture.entry.batter)) return false
    const end = fixture.people.find(([origin]) => origin === last)?.[1]
    if (end === undefined) return false
    if (last === B) return end.base === First
    const lowerOrigins = origins.slice(1, origins.indexOf(last))
    return rank(end.base) <= rank(last) + 1 &&
      lowerOrigins.every((base) => fixture.people.some(([origin]) => origin === base)) &&
      !outs.slice(0, -1).some((earlier) => origins.indexOf(earlier) < origins.indexOf(last))
  })

const checkOrders = (outcomes: ResolvedOutcomes, outs: OutOrder, crossings: OutOrder) => {
  const moments = [...outs.slice(0, -1), ...crossings, ...outs.slice(-1)]
  moments.forEach((origin, index) => {
    const stated = Option.flatMap(outcomes[origin], (each) => each.stated)
    assert(Option.isSome(stated) && "order" in stated.value)
    expect(stated.value.order).toEqual(Option.some(index + 1))
  })
}

const countedBy = (outcomes: ResolvedOutcomes, crossings: OutOrder) =>
  crossings.filter((origin) => Option.exists(outcomes[origin], ({ destination }) =>
    Predicate.isTagged(destination, DestinationKind.enums.Home) && destination.counted))

const checkPlay = (
  fixture: GeneratedClick, decision: Decision, forceRemoved: boolean,
) => {
  const { outcomes, score, uncounted } = verifyAccepted(fixture, decision)
  const outs = outOrderOf(fixture)
  const crossings = crossingOrderOf(fixture)
  const thirdOut = endedHalf(fixture)
  for (const [origin, place] of fixture.people) checkPlace(outcomes, origin, place)
  if (thirdOut && crossings.length > 0) checkOrders(outcomes, outs, crossings)
  const canceled = thirdOut && Option.isSome(forcedThird(fixture, outs)) && !forceRemoved
  const counted = canceled ? [] : fixture.walkOffPossible ? crossings.slice(0, 1) : crossings
  expect(countedBy(outcomes, crossings)).toEqual(counted)
  expect(uncounted).toEqual(crossings.filter((origin) => !counted.includes(origin)))
  const side = fixture.walkOffPossible ? Team.enums.HomeTeam : Team.enums.VisitingTeam
  expect(score[side] - fixture.state.score[side]).toBe(counted.length)
}

const complete = (fixture: GeneratedClick, after: Decision, answers: ClickAnswers) => {
  const force = handSet(fixture) && endedHalf(fixture) && crossingOrderOf(fixture).length > 0
    ? forcedThird(fixture, outOrderOf(fixture)) : Option.none()
  if (Option.isSome(force)) {
    expect(after).toEqual({ _tag: kinds.Force, origin: force.value })
    for (const held of [true, false]) {
      const answered = withParticipant(answers, force.value, (each) =>
        ({ ...each, forceHeld: Option.some(held) }))
      checkPlay(fixture, decide(fixture, answered), !held)
    }
  } else checkPlay(fixture, after, false)
}

const checkCoverage = (fixtures: ReadonlyArray<GeneratedClick>) => {
  const buttons = new Set(fixtures.map(({ click }) => click.button))
  const lengths = new Set(fixtures.map(({ click }) => click.fielders.length))
  const situations = new Set(fixtures.map(({ state }) =>
    [state.outs, ...Object.values(state.bases).map(Option.isSome)].join(",")))
  expect(buttons).toEqual(new Set(allButtons))
  expect(lengths).toEqual(new Set([0, 1, 2, 3, 4]))
  expect(situations.size).toBe(24)
  expect(fixtures.some(({ click }) => new Set(click.fielders).size < click.fielders.length)).toBe(true)
  expect(fixtures.some(({ walkOffPossible }) => walkOffPossible)).toBe(true)
}

it.effect("asked answers complete legal generated entries with matching places, credits and runs", () =>
  Effect.gen(function* () {
    const fixtures = yield* cases
    checkCoverage(fixtures)
    let asked = 0
    let manual = 0
    let force = 0
    for (const fixture of fixtures) {
      const before = decide(fixture)
      const answers = respond(fieldFacts(before))
      const after = decide(fixture, answers)
      complete(fixture, after, answers)
      asked += Number(Predicate.isTagged(before, kinds.Missing) || Predicate.isTagged(after, kinds.Force))
      manual += Number(handSet(fixture))
      force += Number(Predicate.isTagged(after, kinds.Force))
    }
    expect(asked * 5).toBeGreaterThanOrEqual(fixtures.length)
    expect(manual * 3).toBeGreaterThanOrEqual(fixtures.length)
    expect(force).toBeGreaterThan(0)
  }))

const collisionFor = (fixture: GeneratedClick): Option.Option<GeneratedClick> =>
  Option.gen(function* () {
    const { state, entry } = fixture
    if (state.outs !== 0 || Option.isNone(entry.batter)) return yield* Option.none()
    const safe = fixture.people.filter(([, place]) => !place.retired)
    const [standing, base] = yield* Arr.findFirst(safe, ([, place]) => place.base !== H)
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
