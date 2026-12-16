// What the strict decoder of a game event refuses, combination layer
// (T03, property 1; coordinator rulings 3, F3 and F6): facts that are
// legal alone and not together. Each runner-part kind is tried in both
// `parts` and `alongside`, refused and accepted, with the whole path.
import { describe, expect, it } from "@effect/vitest"
import { Record as Rec, Result } from "effect"
import { Bases, PlateBases, RunnerOrigins } from "../../src/domain/bases.ts"
import { decodeGameEvent, GameEventKinds } from "../../src/domain/events.ts"
import { PlayMarks, RunnerPlayKinds } from "../../src/domain/plays.ts"
import {
  FieldingPositions,
  SubstitutionRoles,
} from "../../src/domain/positions.ts"
import {
  batterPlayControl,
  homeOutcome,
  outOutcome,
  pitchControl,
  reachedOutcome,
  runnerPlayControl,
  substitutionControl,
} from "../support/controls.ts"
import { without } from "../support/encoded.ts"
import {
  alongside,
  refused,
  withOutcome,
  withPart,
} from "../support/event-refusals.ts"

/** Whether the strict decoder accepts an event. */
const accepted = (input: unknown) => Result.isSuccess(decodeGameEvent(input))

describe("outcomes", () => {
  it("forceRemovedAtOut on a runner who is safe, or who scores", () => {
    expect(refused(withOutcome(Bases.First, { ...reachedOutcome, forceRemovedAtOut: true }))).toEqual([["runners", Bases.First, "forceRemovedAtOut"]])
    expect(refused(withOutcome(Bases.First, { ...homeOutcome, forceRemovedAtOut: true }))).toEqual([["runners", Bases.First, "forceRemovedAtOut"]])
  })

  it("an explicit false force flag", () => {
    expect(refused(withOutcome(Bases.First, { ...outOutcome, forceRemovedAtOut: false }))).toEqual([["runners", Bases.First, "forceRemovedAtOut"]])
  })

  it("an order on a reached outcome, and run marks on an out", () => {
    expect(refused(withOutcome(Bases.First, { ...reachedOutcome, order: 1 }))).toEqual([["runners", Bases.First, "order"]])
    expect(refused(withOutcome(Bases.First, { ...outOutcome, rbi: homeOutcome.rbi }))).toEqual([["runners", Bases.First, "rbi"]])
    expect(refused(withOutcome(Bases.First, { ...outOutcome, runMark: homeOutcome.runMark }))).toEqual([["runners", Bases.First, "runMark"]])
  })

  it("an outcome for the batter on a runner play", () => {
    const runners = { ...runnerPlayControl.runners, [RunnerOrigins.Batter]: reachedOutcome }
    expect(refused({ ...runnerPlayControl, runners })).toEqual([["runners", RunnerOrigins.Batter]])
  })

  it("two outcomes for one runner, the same or different", () => {
    expect(refused(withOutcome(Bases.Second, [homeOutcome, outOutcome]))).toEqual([["runners", Bases.Second]])
    expect(refused(withOutcome(Bases.Second, [homeOutcome, homeOutcome]))).toEqual([["runners", Bases.Second]])
  })
})

describe("marks", () => {
  it("a repeated mark, next to it or with another between", () => {
    const { ForceOut, SacrificeFly } = PlayMarks
    expect(refused({ ...batterPlayControl, marks: [ForceOut, ForceOut] })).toEqual([["marks"]])
    expect(refused({ ...batterPlayControl, marks: [ForceOut, SacrificeFly, ForceOut] })).toEqual([["marks"]])
  })
})

const { Balk, CaughtStealing, DefensiveIndifference, OtherAdvance, PassedBall } = RunnerPlayKinds
const { Pickoff, PickoffCaughtStealing, StolenBase, WildPitch } = RunnerPlayKinds

/** A part of a kind, with a base or with none. */
const part = (kind: string, base?: string) =>
  base === undefined ? { _tag: kind, fielders: [] } : { _tag: kind, base, fielders: [] }

/** The kinds toward second, third or home. */
const towardKinds = [StolenBase, CaughtStealing, PickoffCaughtStealing]

/** The kinds with no base. */
const baselessKinds = [Balk, DefensiveIndifference, OtherAdvance, PassedBall, WildPitch]

/** Every part that ruling 3 rules out, named. */
const refusedParts: ReadonlyArray<readonly [string, unknown]> = [
  ...towardKinds.flatMap((kind) => [
    [`${kind} of first`, part(kind, Bases.First)] as const,
    [`${kind} with no base`, part(kind)] as const,
  ]),
  [`${Pickoff} at home`, part(Pickoff, PlateBases.HomePlate)],
  [`${Pickoff} with no base`, part(Pickoff)],
  ...baselessKinds.map((kind) => [`${kind} with a base`, part(kind, Bases.Second)] as const),
]

/** Every part that ruling 3 allows, named. */
const acceptedParts: ReadonlyArray<readonly [string, unknown]> = [
  ...towardKinds.flatMap((kind) =>
    [Bases.Second, Bases.Third, PlateBases.HomePlate].map((base) => [`${kind} of ${base}`, part(kind, base)] as const),
  ),
  ...[Bases.First, Bases.Second, Bases.Third].map((base) => [`${Pickoff} at ${base}`, part(Pickoff, base)] as const),
  ...baselessKinds.map((kind) => [kind, part(kind)] as const),
]

describe("runner-play parts: a base exactly where the kind has one", () => {
  it("covers all nine kinds", () => {
    expect([...towardKinds, Pickoff, ...baselessKinds].sort()).toEqual(Rec.values(RunnerPlayKinds).sort())
  })

  it.each(refusedParts)("%s, in parts", (_, each) => {
    expect(refused(withPart(each))).toEqual([["parts", 0, "base"]])
  })

  it.each(refusedParts)("%s, alongside", (_, each) => {
    expect(refused(alongside(each))).toEqual([["alongside", 0, "base"]])
  })

  it.each(acceptedParts)("%s decodes in parts and alongside", (_, each) => {
    expect(accepted(withPart(each))).toBe(true)
    expect(accepted(alongside(each))).toBe(true)
  })
})

describe("other combinations", () => {
  it("a substitution with no slot for any role but a fielder at pitcher", () => {
    const noSlot = without(substitutionControl, "slot")
    expect(refused(noSlot)).toEqual([["slot"]])
    const pitcher = { _tag: SubstitutionRoles.Fielder, position: FieldingPositions.Pitcher }
    expect(refused({ ...noSlot, role: { ...pitcher, position: FieldingPositions.Catcher } })).toEqual([["slot"]])
    for (const role of [SubstitutionRoles.DesignatedHitter, SubstitutionRoles.PinchHitter, SubstitutionRoles.PinchRunner]) {
      expect(refused({ ...noSlot, role: { _tag: role } })).toEqual([["slot"]])
    }
    expect(accepted({ ...noSlot, role: pitcher })).toBe(true)
  })

  it("a batted ball with neither a type nor a location", () => {
    // Each fact alone is optional; the ball itself refuses having neither.
    expect(refused({ ...batterPlayControl, battedBall: {} })).toEqual([["battedBall"]])
  })

  it("the kind of event given fields of another kind", () => {
    // The decoder stops at its first issue, the first key a pickoff throw
    // does not have.
    expect(refused({ ...pitchControl, _tag: GameEventKinds.PickoffThrow })).toEqual([["outcome"]])
  })
})
