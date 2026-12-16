// The end of T04's support (coordinator ruling 3 and ruling R1, item
// 2): what T04 refuses as T05's or T06's, one test per case, and the
// event that completes the top of the ninth, which is applied while
// every event after it is refused.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Bases } from "../../src/domain/bases.ts"
import {
  GameEventKinds,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import type { EventRef } from "../../src/domain/effective.ts"
import { CallReasons, Teams } from "../../src/domain/game.ts"
import { BatterResults, PlayMarks } from "../../src/domain/plays.ts"
import { SubstitutionRoles } from "../../src/domain/positions.ts"
import {
  LaterTranches,
  NotYetSupported,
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
import { after, at, seeded, view } from "../support/step.ts"

/** The refusal for T05. */
const forT05 = (event: EventRef) =>
  new NotYetSupported({ event, tranche: LaterTranches.T05 })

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

/** The ten results T05 scores. */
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

describe("ruling 3: what T04 refuses as T05's", () => {
  it.each(laterResults)("the batter result %s", (result) => {
    expectRefusal({ seed: {}, events: [play(result, "d1")], refusal: forT05 })
  })

  it("a third out while a runner crosses the plate", () => {
    const steal = onPitch([caughtStealing(Bases.Second)], {
      [Bases.Third]: home(),
    })
    expectRefusal({
      seed: { outs: 2, bases: { [Bases.First]: "d5", [Bases.Third]: "d6" } },
      events: [ball, steal],
      refusal: forT05,
    })
  })

  it("a play that states an order", () => {
    expectRefusal({
      seed: { bases: { [Bases.Third]: "d6" } },
      events: [ball, onPitch([wildPitch], { [Bases.Third]: home(1) })],
      refusal: forT05,
    })
  })

  it("a play whose only deferred field is an order on an out", () => {
    const state = after(seeded(onFirst), at("4@B#1 (8@C)", ball))
    const caught = onPitch([caughtStealing(Bases.Second)], {
      [Bases.First]: out(Bases.Second, { order: 1 }),
    })
    const event = at("5@B#2 (9@C)", caught)
    const unordered = onPitch([caughtStealing(Bases.Second)], {
      [Bases.First]: out(Bases.Second),
    })
    expect(Result.isSuccess(step(state, at("5@B#2", unordered)))).toBe(true)
    expect(step(state, event)).toEqual(Result.fail(forT05(event.ref)))
    expect(state).toEqual(after(seeded(onFirst), at("4@B#1 (8@C)", ball)))
  })

  it("a play that states forceRemovedAtOut", () => {
    const removed = out(Bases.Second, { forceRemovedAtOut: true })
    expectRefusal({
      seed: onFirst,
      events: [
        ball,
        ball,
        ball,
        ball,
        walk("d1", { runners: { [Bases.First]: removed } }),
      ],
      refusal: forT05,
    })
  })

  it("a play that states a mark", () => {
    expectRefusal({
      seed: {},
      events: [strikeout("d1", { marks: [PlayMarks.Throw] })],
      refusal: forT05,
    })
  })

  it("a balk alongside a batter play (coordinator ruling R1, item 5)", () => {
    expectRefusal({
      seed: onFirst,
      events: [strikeout("d1", { alongside: [balk] })],
      refusal: forT05,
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
