// The end of the step's support (coordinator ruling 3 and ruling R1,
// item 2): what T04 refused as T05's, each case now with the result or
// the refusal T05 gives it, a stated order kept in the resolution of a
// play that leaves the half open (task ruling 9); what is still T06's,
// one test per case; and
// the event that completes the top of the ninth, which is applied while
// every event after it is refused.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Bases, RunnerOrigins } from "../../src/domain/bases.ts"
import {
  GameEventKinds,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import type { EventRef } from "../../src/domain/effective.ts"
import { CallReasons, Teams } from "../../src/domain/game.ts"
import { BatterResults, PlayMarks } from "../../src/domain/plays.ts"
import { SubstitutionRoles } from "../../src/domain/positions.ts"
import {
  BalkAlongsideBatterPlay,
  LaterTranches,
  NotYetSupported,
  PlayOrderMissing,
  step,
} from "../../src/features/step.ts"
import { player } from "../support/cards.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import {
  balk,
  ball,
  caughtStealing,
  comment,
  home,
  onPitch,
  out,
  play,
  strikeout,
  walk,
  wildPitch,
} from "../support/plays.ts"
import { ordersOf } from "../support/resolved.ts"
import {
  after,
  at,
  lastApplied,
  played,
  seeded,
  view,
} from "../support/step.ts"

/** The refusal for T06. */
const forT06 = (event: EventRef) =>
  new NotYetSupported({ event, tranche: LaterTranches.T06 })

/** A substitution: a pinch hitter for the visitors' leadoff slot. */
const substitution: EncodedGameEvent = {
  _tag: GameEventKinds.Substitution,
  team: Teams.VisitingTeam,
  player: player("ph1"),
  slot: 1,
  role: { _tag: SubstitutionRoles.PinchHitter },
}

/** A called game. */
const called: EncodedGameEvent = {
  _tag: GameEventKinds.GameCalled,
  reason: CallReasons.Weather,
}

/** The ten results T04 refused and T05 scores. */
const laterResults = [
  BatterResults.FieldedOut,
  BatterResults.Single,
  BatterResults.Double,
  BatterResults.Triple,
  BatterResults.HomeRun,
  BatterResults.GroundRuleDouble,
  BatterResults.ReachedOnError,
  BatterResults.FieldersChoice,
  BatterResults.CatchersInterference,
  BatterResults.FoulFlyError,
]

const onFirst = { bases: { [Bases.First]: "d5" } }

describe("what T04 refused as T05's, as T05 scores it", () => {
  it.each(laterResults)("the batter result %s is applied", (result) => {
    const event = at("2@A#0", play(result, "d1"))
    expect(Result.isSuccess(step(seeded({}), event))).toBe(true)
  })

  it("a third out while a runner crosses the plate, with no order", () => {
    const steal = onPitch([caughtStealing(Bases.Second)], {
      [Bases.Third]: home(),
    })
    expectRefusal({
      seed: { outs: 2, bases: { [Bases.First]: "d5", [Bases.Third]: "d6" } },
      events: [ball, steal],
      refusal: (event) =>
        new PlayOrderMissing({ event, origins: [Bases.First, Bases.Third] }),
    })
  })

  it("a play that states an order is applied, the run in", () => {
    const state = played(
      { bases: { [Bases.Third]: "d6" } },
      ball,
      onPitch([wildPitch], { [Bases.Third]: home(1) }),
    )
    expect(view(state)).toMatchObject({ bases: "- - -", score: "1-0" })
  })

  it("a runner play that leaves the half open keeps its order", () => {
    const applied = lastApplied(
      { bases: { [Bases.First]: "d5", [Bases.Third]: "d6" } },
      ball,
      onPitch([caughtStealing(Bases.Second)], {
        [Bases.Third]: home(1),
        [Bases.First]: out(Bases.Second, { order: 2 }),
      }),
    )
    const orders = { [Bases.First]: 2, [Bases.Third]: 1 }
    expect(ordersOf(applied)).toEqual({ play: orders, resolved: orders })
    expect(view(applied.after)).toMatchObject({ out: 1, score: "1-0" })
  })

  it("a batter play that leaves the half open keeps its order", () => {
    const applied = lastApplied(
      onFirst,
      play(BatterResults.FieldedOut, "d1", {
        runners: {
          [Bases.First]: out(Bases.Second, { order: 1 }),
          [RunnerOrigins.Batter]: out(Bases.First, { order: 2 }),
        },
      }),
    )
    const orders = { [Bases.First]: 1, [RunnerOrigins.Batter]: 2 }
    expect(ordersOf(applied)).toEqual({ play: orders, resolved: orders })
    expect(view(applied.after)).toMatchObject({ out: 2, bases: "- - -" })
  })

  it("a play whose only stated order is on an out is applied", () => {
    const state = after(seeded(onFirst), at("4@B#1 (8@C)", ball))
    const caught = onPitch([caughtStealing(Bases.Second)], {
      [Bases.First]: out(Bases.Second, { order: 1 }),
    })
    const event = at("5@B#2 (9@C)", caught)
    const unordered = onPitch([caughtStealing(Bases.Second)], {
      [Bases.First]: out(Bases.Second),
    })
    const plain = step(state, at("5@B#2", unordered))
    const ordered = step(state, event)
    expect(Result.isSuccess(plain) && Result.isSuccess(ordered)).toBe(true)
    if (Result.isSuccess(plain) && Result.isSuccess(ordered)) {
      expect(view(ordered.success.after)).toEqual(view(plain.success.after))
    }
    expect(state).toEqual(after(seeded(onFirst), at("4@B#1 (8@C)", ball)))
  })

  it("a play that states forceRemovedAtOut on a forced runner", () => {
    const removed = out(Bases.Second, { forceRemovedAtOut: true })
    const state = played(
      onFirst,
      ball,
      ball,
      ball,
      ball,
      walk("d1", { runners: { [Bases.First]: removed } }),
    )
    expect(view(state)).toMatchObject({ out: 1, bases: "d1 - -" })
  })

  it("a play that states a mark is applied", () => {
    const state = played({}, strikeout("d1", { marks: [PlayMarks.Throw] }))
    expect(view(state)).toMatchObject({ out: 1, due: "d2" })
  })

  it("a balk alongside a batter play (task ruling 7)", () => {
    expectRefusal({
      seed: onFirst,
      events: [strikeout("d1", { alongside: [balk] })],
      refusal: (event) => new BalkAlongsideBatterPlay({ event }),
    })
  })
})

describe("ruling 3: what T04 refuses as T06's", () => {
  it("a substitution", () => {
    expectRefusal({ seed: {}, events: [substitution], refusal: forT06 })
  })

  it("a called game", () => {
    expectRefusal({ seed: {}, events: [called], refusal: forT06 })
  })

  it("the top of the ninth's last event applies; no later event does", () => {
    const topNinth = seeded({ inning: 9, outs: 2 })
    const bottom = after(topNinth, at("2@A#0", strikeout("d1")))
    expect(view(bottom).inn).toBe("B9")
    for (const event of [ball, comment("x"), walk("bumba001")]) {
      const next = at("3@A#0", event)
      expect(step(bottom, next)).toEqual(Result.fail(forT06(next.ref)))
    }
  })
})
