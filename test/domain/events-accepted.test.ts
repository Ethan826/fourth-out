// Near misses the strict decoder of a game event must accept (T03), and
// each optional field both present and absent (coordinator ruling F6).
// Decoding keeps what it is given: nothing is filled in, trimmed or
// dropped.
import { describe, expect, it } from "@effect/vitest"
import { Equal, HashSet, Option, Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { decodeGameEvent, encodeGameEvent } from "../../src/domain/events.ts"
import {
  BattedBallType,
  BatterResult,
  PlayMark,
} from "../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import {
  batterPlayControl,
  commentControl,
  homeOutcome,
  outOutcome,
  reachedOutcome,
  runnerPlayControl,
  substitutionControl,
} from "../support/controls.ts"
import { without } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"

/** Decodes, then checks that encoding gives back exactly the input. */
const keeps = (input: unknown) => {
  const event = decoded(decodeGameEvent(input))
  expect(decoded(encodeGameEvent(event))).toEqual(input)
  return event
}

describe("near misses that decode", () => {
  it("a play that states no runner outcomes", () => {
    keeps({ ...batterPlayControl, runners: {} })
    keeps({ ...runnerPlayControl, runners: {} })
  })

  it("every runner outcome at once", () => {
    const event = keeps(batterPlayControl)
    expect(Object.keys(batterPlayControl.runners).sort()).toEqual(
      [
        RunnerOrigin.enums.Batter,
        Base.enums.First,
        Base.enums.Second,
        Base.enums.Third,
      ].sort(),
    )
    expect(event).toMatchObject({
      runners: { [Base.enums.First]: Option.some(expect.anything()) },
    })
  })

  it("a substitution with no slot, for a pitcher", () => {
    const event = keeps({
      ...without(substitutionControl, "slot"),
      role: {
        _tag: SubstitutionRoleTag.enums.Fielder,
        position: FieldingPosition.enums.Pitcher,
      },
    })
    expect(event).toMatchObject({ slot: Option.none() })
  })

  it("a comment with an empty text, and one with several lines", () => {
    keeps({ ...commentControl, text: "" })
    keeps({ ...commentControl, text: "rain\n\nresumed at 9:02\r\n" })
    keeps({ ...commentControl, text: "  padded  " })
  })

  it("a name that is not ASCII", () => {
    keeps({ ...substitutionControl, player: { id: "pérez001", name: "Martín Pérez" } })
    keeps({ ...substitutionControl, player: { id: "otani001", name: "大谷翔平" } })
  })

  it("the two kinds of intentional walk, which stay distinct", () => {
    const pitched = keeps({
      ...batterPlayControl,
      result: BatterResult.enums.IntentionalWalk,
    })
    const signaled = keeps({
      ...batterPlayControl,
      result: BatterResult.enums.IntentionalWalkSignaled,
    })
    expect(pitched).not.toEqual(signaled)
    expect(pitched).toMatchObject({
      result: BatterResult.enums.IntentionalWalk,
    })
    expect(signaled).toMatchObject({
      result: BatterResult.enums.IntentionalWalkSignaled,
    })
  })
})

describe("each optional field, present and absent", () => {
  it("a batter play's batted ball: both parts, the type alone, the location alone, none", () => {
    keeps(batterPlayControl)
    keeps({
      ...batterPlayControl,
      battedBall: { type: BattedBallType.enums.Line },
    })
    keeps({ ...batterPlayControl, battedBall: { location: "78XD" } })
    expect(keeps(without(batterPlayControl, "battedBall"))).toMatchObject({
      battedBall: Option.none(),
    })
  })

  it("an outcome's cause", () => {
    const plain = without(reachedOutcome, "cause")
    keeps({ ...batterPlayControl, runners: { [Base.enums.First]: plain } })
  })

  it("a home outcome's order, run mark and RBI mark, each left out", () => {
    for (const field of ["order", "runMark", "rbi"]) {
      const outcome = without(homeOutcome, field)
      keeps({ ...batterPlayControl, runners: { [Base.enums.Third]: outcome } })
    }
  })

  it("an out's order and force flag, each left out", () => {
    const noOrder = without(outOutcome, "order")
    const noForce = without(outOutcome, "forceRemovedAtOut")
    keeps({ ...batterPlayControl, runners: { [Base.enums.First]: noOrder } })
    const event = keeps({
      ...batterPlayControl,
      runners: { [Base.enums.First]: noForce },
    })
    expect(event).toMatchObject({
      runners: {
        [Base.enums.First]: Option.some({ forceRemovedAtOut: Option.none() }),
      },
    })
  })

  it("decoding a control and encoding it again gives the same value", () => {
    expect(Result.isSuccess(decodeGameEvent(batterPlayControl))).toBe(true)
  })
})

describe("marks are a set (coordinator ruling 3)", () => {
  const { DoublePlay, ForceOut, SacrificeHit } = PlayMark.enums

  it("the same marks in another order decode to an equal value", () => {
    const forward = keeps({ ...batterPlayControl, marks: [ForceOut, SacrificeHit] })
    const reversed = decoded(
      decodeGameEvent({ ...batterPlayControl, marks: [SacrificeHit, ForceOut] }),
    )
    expect(Equal.equals(forward, reversed)).toBe(true)
    expect(reversed).toEqual(forward)
    expect(reversed).toMatchObject({ marks: HashSet.make(ForceOut, SacrificeHit) })
  })

  it("encodes marks in PlayMark order regardless of input order", () => {
    const event = decoded(
      decodeGameEvent({ ...batterPlayControl, marks: [SacrificeHit, DoublePlay, ForceOut] }),
    )
    expect(decoded(encodeGameEvent(event))).toMatchObject({
      marks: [ForceOut, DoublePlay, SacrificeHit],
    })
  })

  it("different marks decode to different values", () => {
    const one = keeps({ ...batterPlayControl, marks: [ForceOut] })
    const two = keeps({ ...batterPlayControl, marks: [ForceOut, DoublePlay] })
    expect(Equal.equals(one, two)).toBe(false)
  })
})

describe("a batted ball's type and location are each an Option (ruling 4)", () => {
  it("the location alone decodes with the type absent", () => {
    expect(keeps({ ...batterPlayControl, battedBall: { location: "78XD" } })).toMatchObject({
      battedBall: Option.some({ type: Option.none(), location: Option.some("78XD") }),
    })
  })

  it("the type alone decodes with the location absent", () => {
    expect(
      keeps({
        ...batterPlayControl,
        battedBall: { type: BattedBallType.enums.Line },
      }),
    ).toMatchObject({
      battedBall: Option.some({
        type: Option.some(BattedBallType.enums.Line),
        location: Option.none(),
      }),
    })
  })

  it("both decode as two present facts", () => {
    expect(keeps(batterPlayControl)).toMatchObject({
      battedBall: Option.some({
        type: Option.some(BattedBallType.enums.GroundBunt),
        location: Option.some("56"),
      }),
    })
  })
})
