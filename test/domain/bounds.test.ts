// The bounds of coordinator ruling 3, held by brands (review
// mxq6fkan-how1ag, F2). Each bounded number and nonempty string of the
// decoded types is a branded schema, so a value of its type comes from a
// decoder or from the schema's checked constructor, `makeOption`, which
// gives none outside the bound. The type side is in `types.test.ts`.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { BattingSlot, TeamId, TeamName } from "../../src/domain/game.ts"
import { PlayOrder } from "../../src/domain/outcomes.ts"
import { Balls, Strikes } from "../../src/domain/pitch.ts"
import { Location } from "../../src/domain/play-records.ts"
import { PlayerId, PlayerName } from "../../src/domain/players.ts"

/** Which of `inputs` a checked constructor accepts. */
const accepts = <A>(
  make: (input: A) => Option.Option<unknown>,
  inputs: ReadonlyArray<A>,
): ReadonlyArray<boolean> => inputs.map((input) => Option.isSome(make(input)))

describe("each bounded number has a checked constructor", () => {
  it("a batting slot: 1 to 9, whole", () => {
    const make = (input: number) => BattingSlot.makeOption(input)
    expect(accepts(make, [0, 1, 9, 10, 1.5, -1])).toEqual([false, true, true, false, false, false])
  })

  it("balls: 0 to 3, whole", () => {
    const make = (input: number) => Balls.makeOption(input)
    expect(accepts(make, [-1, 0, 3, 4, 2.5])).toEqual([false, true, true, false, false])
  })

  it("strikes: 0 to 2, whole", () => {
    const make = (input: number) => Strikes.makeOption(input)
    expect(accepts(make, [-1, 0, 2, 3, 1.5])).toEqual([false, true, true, false, false])
  })

  it("an order: a whole number from 1", () => {
    const make = (input: number) => PlayOrder.makeOption(input)
    expect(accepts(make, [-1, 0, 1, 7, 1.5])).toEqual([false, false, true, true, false])
  })
})

describe("each nonempty string has a checked constructor", () => {
  const makers: ReadonlyArray<readonly [string, (input: string) => Option.Option<unknown>]> = [
    ["PlayerId", (input) => PlayerId.makeOption(input)],
    ["PlayerName", (input) => PlayerName.makeOption(input)],
    ["TeamId", (input) => TeamId.makeOption(input)],
    ["TeamName", (input) => TeamName.makeOption(input)],
    ["Location", (input) => Location.makeOption(input)],
  ]

  it.each(makers)("%s refuses the empty string and keeps any other", (_, make) => {
    expect(accepts(make, ["", " ", "x"])).toEqual([false, true, true])
  })
})
