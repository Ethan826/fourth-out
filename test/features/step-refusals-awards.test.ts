// Claim R5 for OutcomeConflictsWithAward (design section 8.6;
// coordinator ruling 4 and ruling R1, items 4 to 6): each award a stated
// or implied outcome can conflict with, on its own case, with every
// field, and the state unchanged afterwards (ruling 10).
import { describe, it } from "@effect/vitest"
import { Base } from "../../src/domain/bases.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { crossed, outAt, reachedAt } from "../../src/features/places.ts"
import { OutcomeConflictsWithAward } from "../../src/features/step.ts"
import {
  balk,
  ball,
  between,
  home,
  out,
  play,
  reached,
  stolenBase,
  walk,
} from "../support/plays.ts"
import { expectRefusal, type Case } from "../support/refusal-cases.ts"

const onFirst = { bases: { [Base.enums.First]: "d5" } }

/** The award cases of section 8.6, each on its own case. */
const cases: ReadonlyArray<Case> = [
  {
    name: "HP.1-3, past a dead-ball award",
    seed: onFirst,
    events: [
      play(BatterResult.enums.HitByPitch, "d1", {
        runners: { [Base.enums.First]: reached(Base.enums.Third) },
      }),
    ],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Base.enums.First,
        stated: reachedAt(Base.enums.Third),
        awarded: reachedAt(Base.enums.Second),
      }),
  },
  {
    name: "a walk with a forced runner stated short of his award",
    seed: onFirst,
    events: [
      ball,
      ball,
      ball,
      ball,
      walk("d1", {
        runners: { [Base.enums.First]: reached(Base.enums.First) },
      }),
    ],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Base.enums.First,
        stated: reachedAt(Base.enums.First),
        awarded: reachedAt(Base.enums.Second),
      }),
  },
  {
    name: "a dead-ball award's out beyond the awarded base",
    seed: onFirst,
    events: [
      play(BatterResult.enums.IntentionalWalkSignaled, "d1", {
        runners: { [Base.enums.First]: out(Base.enums.Third) },
      }),
    ],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Base.enums.First,
        stated: outAt(Base.enums.Third),
        awarded: reachedAt(Base.enums.Second),
      }),
  },
  {
    name: "a balk, and a runner safe beyond it with no error on the play",
    seed: { bases: { [Base.enums.Second]: "d5" } },
    events: [between([balk], { [Base.enums.Second]: home() })],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Base.enums.Second,
        stated: crossed,
        awarded: reachedAt(Base.enums.Third),
      }),
  },
  {
    name: "an implied steal against an unforced runner's dead-ball stay",
    seed: { bases: { [Base.enums.Second]: "d6" } },
    events: [
      play(BatterResult.enums.HitByPitch, "d1", {
        alongside: [stolenBase(Base.enums.Third)],
      }),
    ],
    refusal: (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: Base.enums.Second,
        stated: reachedAt(Base.enums.Third),
        awarded: reachedAt(Base.enums.Second),
      }),
  },
]

describe("claim R5: OutcomeConflictsWithAward, the state unchanged", () => {
  it.each(cases.map((each) => [each.name, each] as const))("%s", (_, each) => {
    expectRefusal(each)
  })
})
