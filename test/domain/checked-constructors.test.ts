// The rules that a check on a whole record holds, held by brands (review
// mxq72spc-54wzcz, F2): a batted ball states a type, a location or both,
// and a substitution leaves out its slot only for a fielder at pitcher.
// A value of either type comes from a decoder or from the schema's
// checked constructor, `makeOption`, which gives none when the rule is
// broken, and every value it gives encodes. The type side is in
// `types.test.ts`.
import { assert, describe, expect, it } from "@effect/vitest"
import { Option, Result, Schema } from "effect"
import {
  BatterPlay,
  decodeGameEvent,
  encodeGameEvent,
  Substitution,
  type GameEvent,
} from "../../src/domain/events.ts"
import { BattingSlot } from "../../src/domain/game.ts"
import { BattedBall, Location } from "../../src/domain/play-records.ts"
import { BattedBallType } from "../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
  type SubstitutionRole,
} from "../../src/domain/positions.ts"
import { batterPlayControl, substitutionControl } from "../support/controls.ts"

/** A decoded control, narrowed by `is` to the kind it was written as. */
const decodedControl = <A extends GameEvent>(
  encoded: unknown,
  is: (event: GameEvent) => event is A,
): A =>
  Result.match(decodeGameEvent(encoded), {
    onSuccess: (event) => (is(event) ? event : assert.fail("decoded another kind")),
    onFailure: (error) => assert.fail(`control refused: ${error.message}`),
  })

/** Whether an event that a checked constructor gave encodes. */
const encodes = (event: Parameters<typeof encodeGameEvent>[0]): boolean =>
  Result.isSuccess(encodeGameEvent(event))

describe("a batted ball comes only from its checked constructor", () => {
  const type = Option.some(BattedBallType.enums.Fly)
  const location = Location.makeOption("78")
  const balls = [
    { type, location },
    { type, location: Option.none() },
    { type: Option.none(), location },
    { type: Option.none(), location: Option.none() },
  ]

  it("gives a ball with a type, a location or both, and none with neither", () => {
    expect(balls.map((ball) => Option.isSome(BattedBall.makeOption(ball)))).toEqual([
      true,
      true,
      true,
      false,
    ])
  })

  it("gives only balls that encode in a batter play", () => {
    const play = decodedControl(batterPlayControl, Schema.is(BatterPlay))
    const encoded = balls.flatMap((ball) =>
      Option.toArray(BattedBall.makeOption(ball)).map((made) =>
        encodes({ ...play, battedBall: Option.some(made) }),
      ),
    )
    expect(encoded).toEqual([true, true, true])
  })
})

describe("a substitution comes only from its checked constructor", () => {
  const control = decodedControl(substitutionControl, Schema.is(Substitution))
  const slot = BattingSlot.makeOption(9)
  const roles: ReadonlyArray<SubstitutionRole> = [
    {
      _tag: SubstitutionRoleTag.enums.Fielder,
      position: FieldingPosition.enums.Pitcher,
    },
    {
      _tag: SubstitutionRoleTag.enums.Fielder,
      position: FieldingPosition.enums.LeftField,
    },
    { _tag: SubstitutionRoleTag.enums.DesignatedHitter },
    { _tag: SubstitutionRoleTag.enums.PinchHitter },
    { _tag: SubstitutionRoleTag.enums.PinchRunner },
  ]

  /** What the constructor gives for each role, with the slot given. */
  const madeFor = (given: Option.Option<BattingSlot>) =>
    roles.map((role) => Substitution.makeOption({ ...control, role, slot: given }))

  it("leaves out the slot only for a fielder at pitcher", () => {
    expect(madeFor(Option.none()).map(Option.isSome)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ])
    expect(madeFor(slot).map(Option.isSome)).toEqual([true, true, true, true, true])
  })

  it("gives only substitutions that encode", () => {
    const made = [...madeFor(Option.none()), ...madeFor(slot)].flatMap(Option.toArray)
    expect(made.map(encodes)).toEqual(made.map(() => true))
    expect(made.length).toBe(6)
  })
})
