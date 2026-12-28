import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Option, Predicate } from "effect"
import { DestinationKind, type RunnerOrigin } from "../../src/domain/bases.ts"
import { ClickEntryKind, type ClickAnswers } from
  "../../src/domain/click-play.ts"
import { Team } from "../../src/domain/game.ts"
import type { LikelyPlace } from "../../src/domain/likely-results.ts"
import type { ResolvedOutcomes } from "../../src/domain/resolution.ts"
import {
  allButtons, rank, type GeneratedClick,
} from "./click-generator.ts"
import {
  B, First, H, buttons, errorCredit, f, kinds, safe,
} from "./click-fixtures.ts"

import {
  cases, decide, fieldFacts, origins, respond, verifyAccepted, withParticipant,
  type Decision,
} from "./click-property-support.ts"

type OutOrder = ReadonlyArray<RunnerOrigin>

const handSet = (fixture: GeneratedClick) =>
  Predicate.isTagged(fixture.entry, ClickEntryKind.enums.HandSet)
const crosses = (place: LikelyPlace) => !place.retired && place.base === H
const endedHalf = ({ state, people }: GeneratedClick) =>
  state.outs + people.filter(([, place]) => place.retired).length === 3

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
  const button = fixture.click.button
  const homeRun = button === buttons.HomeRun
  const counted = canceled ? [] : fixture.walkOffPossible && !homeRun ? crossings.slice(0, 1) : crossings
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
  checkBattedBallDestinations(fixtures)
}

const checkBattedBallDestinations = (fixtures: ReadonlyArray<GeneratedClick>) => {
  for (const { people, entry, click } of fixtures) {
    if (click.button === buttons.Strikeout) continue
    if (Option.isNone(entry.batter) || !entry.batter.value.retired) continue
    const floor = rank(entry.batter.value.base)
    const staysAhead = ([, place]: GeneratedClick["people"][number]) =>
      place.retired || crosses(place) || rank(place.base) > floor
    expect(people.every(staysAhead),
      JSON.stringify({ click, people })).toBe(true)
  }
}

it.effect("generates strikeouts with runners holding their bases", () =>
  Effect.gen(function* () {
    const fixtures = yield* cases
    const strikeouts = fixtures.filter(({ click }) =>
      click.button === buttons.Strikeout)
    expect(strikeouts.some(({ state }) => Option.isSome(state.bases[First])))
      .toBe(true)
    for (const { people } of strikeouts) {
      for (const [origin, place] of people) {
        if (origin !== B) expect(place).toEqual(safe(origin))
      }
    }
  }))

it.effect("generates a triple with a scoring runner and the batter out at home",
  () => Effect.gen(function* () {
    const fixtures = yield* cases
    const hasScoringRunner = ({ people }: GeneratedClick) =>
      people.some(([origin, place]) => origin !== B && crosses(place))
    const isOutAtHome = (place: LikelyPlace) => place.retired && place.base === H
    expect(fixtures.some((fixture) => fixture.click.button === buttons.Triple &&
      Option.exists(fixture.entry.batter, isOutAtHome) &&
      hasScoringRunner(fixture))).toBe(true)
  }))

it.effect("asked answers complete legal generated entries with matching places, credits and runs", () =>
  Effect.gen(function* () {
    const fixtures = yield* cases
    checkCoverage(fixtures)
    let asked = 0
    let manual = 0
    let force = 0
    let withPitch = 0
    for (const fixture of fixtures) {
      const before = decide(fixture)
      const answers = respond(fieldFacts(before))
      const after = decide(fixture, answers)
      complete(fixture, after, answers)
      asked += Number(Predicate.isTagged(before, kinds.Missing) || Predicate.isTagged(after, kinds.Force))
      manual += Number(handSet(fixture))
      force += Number(Predicate.isTagged(after, kinds.Force))
      withPitch += Number(Predicate.isTagged(after, kinds.Ready) && after.events.length === 2)
    }
    expect(asked * 5).toBeGreaterThanOrEqual(fixtures.length)
    expect(manual * 3).toBeGreaterThanOrEqual(fixtures.length)
    expect(force).toBeGreaterThan(0)
    expect(withPitch).toBeGreaterThan(0)
  }))
