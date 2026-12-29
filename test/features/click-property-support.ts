import { assert } from "@effect/vitest"
import { Arbitrary, Array as Arr, Effect, HashMap, Option, Predicate } from "effect"
import type { RunnerOrigin } from "../../src/domain/bases.ts"
import type { ClickAnswers, ClickFact, ParticipantAnswers } from "../../src/domain/click-play.ts"
import { actFor } from "../../src/features/click-act.ts"
import { applied } from "../support/step.ts"
import { allButtons, clickDraw, generateClick, generateTimingClicks, type GeneratedClick } from "./click-generator.ts"
import { B, First, Second, Third, f, facts, identity, kinds } from "./click-fixtures.ts"

export const origins = [B, First, Second, Third]
const noAnswer: ParticipantAnswers = {
  outFielders: Option.none(), errorFielders: Option.none(), forceHeld: Option.none(),
}
export const empty: ClickAnswers = {
  mainError: Option.none(), byOrigin: Option.none(), shortCount: Option.none(),
  umpireCount: Option.none(),
}
const askedOut = Option.some([f.Catcher, f.Shortstop])
const askedError = Option.some([f.CenterField, f.ThirdBase])
const sample = Arbitrary.sampleEffect(clickDraw, { count: allButtons.length * 16, seed: 2361 })
export const cases = Effect.map(sample, (draws) => [...draws.flatMap((draw, index) =>
  Arr.fromOption(Arr.get(allButtons, index % allButtons.length))
    .map((button) => generateClick(button, draw))),
  ...draws.slice(0, 4).flatMap(generateTimingClicks)])

export const decide = ({ state, click, entry }: GeneratedClick, answers = empty) =>
  actFor(state, click, entry, answers, identity)

export type Decision = ReturnType<typeof decide>

export const fieldFacts = (decision: Decision) =>
  Predicate.isTagged(decision, kinds.Missing) ? decision.facts : Arr.empty<ClickFact>()

export const asksMain = (pending: ReadonlyArray<ClickFact>) =>
  pending.some(Predicate.isTagged(facts.MainError))

export const asks = (pending: ReadonlyArray<ClickFact>, origin: RunnerOrigin, kind: typeof facts.Out | typeof facts.Error) =>
  pending.some((fact) => Predicate.isTagged(fact, kind) && fact.origin === origin)

export const withParticipant = (
  answers: ClickAnswers, origin: RunnerOrigin, change: (each: ParticipantAnswers) => ParticipantAnswers,
): ClickAnswers => {
  const map = Option.getOrElse(answers.byOrigin, () => HashMap.empty<RunnerOrigin, ParticipantAnswers>())
  const current = Option.getOrElse(HashMap.get(map, origin), () => noAnswer)
  return { ...answers, byOrigin: Option.some(HashMap.set(map, origin, change(current))) }
}

export const respond = (pending: ReadonlyArray<ClickFact>): ClickAnswers =>
  origins.reduce<ClickAnswers>((answers, origin) => {
    const out = asks(pending, origin, facts.Out)
    const error = asks(pending, origin, facts.Error)
    if (!out && !error) return answers
    return withParticipant(answers, origin, (each) => ({
      ...each, outFielders: out ? askedOut : Option.none(),
      errorFielders: error ? askedError : Option.none(),
    }))
  }, { ...empty, mainError: asksMain(pending) ? Option.some([f.Shortstop]) : Option.none() })

export const verifyAccepted = (fixture: GeneratedClick, decision: Decision) => {
  assert(Predicate.isTagged(decision, kinds.Ready),
    JSON.stringify({ button: fixture.click.button, people: fixture.people, decision }))
  const [first, ...remaining] = decision.events
  const result = remaining.reduce((current, event) => applied(current.after, event),
    applied(fixture.state, first))
  assert(Option.isSome(result.resolution))
  return { outcomes: result.resolution.value.play.outcomes,
    score: result.after.score, uncounted: decision.uncounted }
}
