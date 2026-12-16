// What the step hands back beside the state (design sections 8.1 and
// 8.2; coordinator ruling R1, item 7; task ruling 8): the score each
// inning's top half began with, and the third out's runner and kind; the
// runner is none when more than one unordered out ends the half.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Bases, RunnerOrigins } from "../../src/domain/bases.ts"
import { Halves, Teams } from "../../src/domain/game.ts"
import { ThirdOutKinds } from "../../src/domain/plays.ts"
import type { GameState } from "../../src/domain/state.ts"
import {
  ball,
  caughtStealing,
  onPitch,
  out,
  strikeout,
  walk,
} from "../support/plays.ts"
import { lastApplied, played, view } from "../support/step.ts"
import { baltimoreOrder } from "../support/worked/setup.ts"

/** Baltimore's batter in a slot, 1 to 9. */
const oriole = (slot: number) => baltimoreOrder[slot - 1] ?? ""

/** The inning-start score as visitors-home. */
const startScore = (state: GameState) =>
  `${String(state.inningStartScore[Teams.VisitingTeam])}-` +
  String(state.inningStartScore[Teams.HomeTeam])

/** Top 1: a run on a bases-loaded walk, then three strikeouts. */
const topOne = [walk("d1"), strikeout("d2"), strikeout("d3"), strikeout("d4")]

/** Bottom 1: four walks, the last forcing in a run, then three strikeouts. */
const bottomOne = [
  walk(oriole(1)),
  walk(oriole(2)),
  walk(oriole(3)),
  walk(oriole(4)),
  strikeout(oriole(5)),
  strikeout(oriole(6)),
  strikeout(oriole(7)),
]

const loaded = {
  bases: { [Bases.First]: "d5", [Bases.Second]: "d6", [Bases.Third]: "d7" },
}

describe("the inning-start score (design section 8.1)", () => {
  it("holds through the bottom half of the inning it began", () => {
    const state = played(loaded, ...topOne)
    expect(view(state)).toMatchObject({ inn: "B1", score: "1-0" })
    expect(startScore(state)).toBe("0-0")
  })

  it("is the score when the next inning's top half begins", () => {
    const state = played(loaded, ...topOne, ...bottomOne)
    expect(view(state)).toMatchObject({ inn: "T2", score: "1-1" })
    expect(startScore(state)).toBe("1-1")
  })

  it("holds while the top half scores", () => {
    const state = played(
      loaded,
      ...topOne,
      ...bottomOne,
      walk("d5"),
      walk("d6"),
      walk("d7"),
      walk("d8"),
    )
    expect(view(state)).toMatchObject({ inn: "T2", score: "2-1" })
    expect(state.half).toBe(Halves.Top)
    expect(startScore(state)).toBe("1-1")
  })
})

describe("the third out's runner (coordinator ruling R1, item 7)", () => {
  it("is the batter when a strikeout alone makes the third out", () => {
    const result = lastApplied({ outs: 2 }, strikeout("d1"))
    const thirdOut = Option.flatMap(result.resolution, (each) => each.thirdOut)
    expect(thirdOut).toEqual(
      Option.some({
        origin: Option.some(RunnerOrigins.Batter),
        kind: Option.some(ThirdOutKinds.BatterBeforeFirst),
      }),
    )
  })

  it("is the runner when a caught stealing alone makes the third out", () => {
    const seed = { outs: 2, bases: { [Bases.First]: "d5" } }
    const steal = onPitch([caughtStealing(Bases.Second)])
    const result = lastApplied(seed, ball, steal)
    const thirdOut = Option.flatMap(result.resolution, (each) => each.thirdOut)
    expect(thirdOut).toEqual(
      Option.some({
        origin: Option.some(Bases.First),
        kind: Option.some(ThirdOutKinds.TimePlay),
      }),
    )
  })

  it("is none, its kind open, when two unordered outs finish the half", () => {
    const seed = { outs: 1, bases: { [Bases.First]: "d5" } }
    const play = strikeout("d1", { alongside: [caughtStealing(Bases.Second)] })
    const result = lastApplied(seed, play)
    expect(view(result.after)).toMatchObject({ inn: "B1", out: 0 })
    const thirdOut = Option.flatMap(result.resolution, (each) => each.thirdOut)
    expect(thirdOut).toEqual(
      Option.some({ origin: Option.none(), kind: Option.none() }),
    )
  })

  it("is the out ordered last when the play states an order", () => {
    const seed = { outs: 1, bases: { [Bases.First]: "d5" } }
    const play = strikeout("d1", {
      alongside: [caughtStealing(Bases.Second)],
      runners: {
        [RunnerOrigins.Batter]: out(Bases.First, { order: 2 }),
        [Bases.First]: out(Bases.Second, { order: 1 }),
      },
    })
    const result = lastApplied(seed, play)
    const thirdOut = Option.flatMap(result.resolution, (each) => each.thirdOut)
    expect(thirdOut).toEqual(
      Option.some({
        origin: Option.some(RunnerOrigins.Batter),
        kind: Option.some(ThirdOutKinds.BatterBeforeFirst),
      }),
    )
  })

  it("is none when the play makes no third out", () => {
    const seed = { bases: { [Bases.First]: "d5" } }
    const play = strikeout("d1", { alongside: [caughtStealing(Bases.Second)] })
    const result = lastApplied(seed, play)
    const thirdOut = Option.flatMap(result.resolution, (each) => each.thirdOut)
    expect(thirdOut).toEqual(Option.none())
  })
})
