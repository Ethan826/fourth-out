// Walks and hit batters (design section 7.7; coordinator ruling R1,
// items 5 and 6, and ruling R3, item F2): only forced runners move; an
// unforced runner has no award on a live-ball walk, so any stated
// destination of his stands, and his award on a dead-ball award is to
// stay. Also the step's reading of a play's outcomes by the declared
// origins only (ruling R3, item F3).
import { assert, describe, expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { reachedAt } from "../../src/features/places.ts"
import { OutcomeConflictsWithAward, step } from "../../src/features/step.ts"
import type { EncodedBatterPlay } from "../support/encoded.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import {
  balk,
  between,
  home,
  out,
  play,
  reached,
  walk,
  withError,
} from "../support/plays.ts"
import {
  eventRef,
  played,
  seeded,
  typed,
  view,
  type Seed,
} from "../support/step.ts"

/** The stated outcomes of a batter play. */
type Runners = EncodedBatterPlay["runners"]

const hitByPitch = (batter: string, runners: Runners) =>
  play(BatterResult.enums.HitByPitch, batter, { runners })

const onFirst: Seed = { bases: { [Base.enums.First]: "d5" } }
const onSecond: Seed = { bases: { [Base.enums.Second]: "d6" } }
const onThird: Seed = { bases: { [Base.enums.Third]: "d7" } }

/** The state after a walk by d1 that states `runners`. */
const walked = (seed: Seed, runners: Runners) =>
  played(seed, walk("d1", { runners }))

describe("walks: only forced runners move", () => {
  it("a runner on second only stays", () => {
    expect(view(played(onSecond, walk("d1")))).toMatchObject({
      bases: "d1 d6 -",
      score: "0-0",
    })
  })

  it("first and third: first to second, third stays", () => {
    const seed = {
      bases: { [Base.enums.First]: "d5", [Base.enums.Third]: "d7" },
    }
    expect(view(played(seed, walk("d1")))).toMatchObject({
      bases: "d1 d5 d7",
      score: "0-0",
    })
  })

  it("loaded: each forced runner advances, and one run scores", () => {
    const seed = {
      bases: {
        [Base.enums.First]: "d5",
        [Base.enums.Second]: "d6",
        [Base.enums.Third]: "d7",
      },
    }
    expect(view(played(seed, walk("d1")))).toMatchObject({
      bases: "d1 d5 d6",
      score: "1-0",
    })
  })

  it("a runner who goes beyond his base on a walk: W.1-3", () => {
    const state = walked(onFirst, {
      [Base.enums.First]: reached(Base.enums.Third),
    })
    expect(view(state)).toMatchObject({ bases: "d1 - d5" })
  })

  it("a forced runner stated short of the award is refused", () => {
    const runners = { [Base.enums.Second]: reached(Base.enums.Second) }
    expectRefusal({
      seed: { bases: { [Base.enums.First]: "d5", [Base.enums.Second]: "d6" } },
      events: [walk("d1", { runners })],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: Base.enums.Second,
          stated: reachedAt(Base.enums.Second),
          awarded: reachedAt(Base.enums.Third),
        }),
    })
  })
})

describe("an unforced runner on a live-ball walk has no award", () => {
  it("the batter out going to second, the runner back to first", () => {
    const state = walked(onSecond, {
      [Base.enums.Second]: reached(Base.enums.First),
      [RunnerOrigin.enums.Batter]: out(Base.enums.Second),
    })
    expect(view(state)).toMatchObject({ out: 1, bases: "d6 - -", due: "d2" })
  })

  it("a runner on third stated back to second on a walk", () => {
    const state = walked(onThird, {
      [Base.enums.Third]: reached(Base.enums.Second),
    })
    expect(view(state)).toMatchObject({ bases: "d1 d7 -", score: "0-0" })
  })

  it("an unforced runner put out at his own base on a walk", () => {
    const state = walked(onThird, { [Base.enums.Third]: out(Base.enums.Third) })
    expect(view(state)).toMatchObject({ out: 1, bases: "d1 - -" })
  })
})

describe("a dead-ball award is exact", () => {
  it("HP.1-3 is refused", () => {
    const runners = { [Base.enums.First]: reached(Base.enums.Third) }
    expectRefusal({
      seed: onFirst,
      events: [hitByPitch("d1", runners)],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: Base.enums.First,
          stated: reachedAt(Base.enums.Third),
          awarded: reachedAt(Base.enums.Second),
        }),
    })
  })

  it("an unforced runner's award on a hit batter is to stay", () => {
    const runners = { [Base.enums.Second]: reached(Base.enums.Third) }
    expectRefusal({
      seed: onSecond,
      events: [hitByPitch("d1", runners)],
      refusal: (event) =>
        new OutcomeConflictsWithAward({
          event,
          origin: Base.enums.Second,
          stated: reachedAt(Base.enums.Third),
          awarded: reachedAt(Base.enums.Second),
        }),
    })
  })
})

/**
 * An event with an undeclared key added to its outcomes, which a
 * structural type allows without a cast.
 */
const withUndeclared = (event: GameEvent, extra: object): GameEvent => {
  if (Predicate.isTagged(event, GameEventKind.enums.BatterPlay)) {
    const runners = { ...event.runners, ...extra }
    return { ...event, runners }
  }
  if (Predicate.isTagged(event, GameEventKind.enums.RunnerPlay)) {
    const runners = { ...event.runners, ...extra }
    return { ...event, runners }
  }
  return assert.fail("not a play")
}

/** The step's result for one event from a seeded state. */
const stepped = (bases: Partial<Record<Base, string>>, event: GameEvent) =>
  step(seeded({ bases }), {
    ref: eventRef("2@A#0"),
    event,
    versions: [eventRef("2@A#0").version],
  })

describe("ruling R3, item F3: only the declared origins are read", () => {
  const first = { [Base.enums.First]: "d5" }
  const forced = walk("d1", {
    runners: { [Base.enums.First]: reached(Base.enums.Second) },
  })

  it("a walk with an undeclared null key gives the walk's state", () => {
    const event = withUndeclared(typed(forced), { annotation: null })
    const result = stepped(first, event)
    expect(Result.map(result, ({ after }) => view(after))).toEqual(
      Result.succeed(view(played({ bases: first }, forced))),
    )
  })

  it("an error on an undeclared key does not let a balk's runner go on", () => {
    const withErrorOnSecond = typed(
      between([balk], { [Base.enums.Second]: withError(home()) }),
    )
    const errorOutcome = Predicate.isTagged(
      withErrorOnSecond,
      GameEventKind.enums.RunnerPlay,
    )
      ? withErrorOnSecond.runners[Base.enums.Second]
      : Option.none()
    const plain = typed(
      between([balk], { [Base.enums.First]: reached(Base.enums.Third) }),
    )
    const event = withUndeclared(plain, { fourth: errorOutcome })
    expect(stepped(first, event)).toEqual(
      Result.fail(
        new OutcomeConflictsWithAward({
          event: eventRef("2@A#0"),
          origin: Base.enums.First,
          stated: reachedAt(Base.enums.Third),
          awarded: reachedAt(Base.enums.Second),
        }),
      ),
    )
  })
})
