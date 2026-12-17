// Properties of the step over generated games of the events T04 scores
// (claim R4, property P9, and the task's Runners, Conservation, Batting
// order and Oracle rows; coordinator ruling R1, item 10). The generated
// games run through `step` and through the plain scorer of
// ./step-oracle.ts, which is written from the rules and not from
// src/features, and the two must agree after every event. The checks
// each property makes are in ../support/game-checks.ts.
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Option, Predicate, Result, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { step } from "../../src/features/step.ts"
import type { EncodedOutcome } from "../support/encoded.ts"
import {
  batting,
  checkBalance,
  checkBattingOrder,
  checkOracle,
  checkRows,
  outsOnPlay,
} from "../support/game-checks.ts"
import { parkMiller, playScript } from "../support/games.ts"
import { between, home, otherAdvance, reached } from "../support/plays.ts"
import { at, seeded } from "../support/step.ts"

/** The largest script number. */
const largest = 1_000_000

/** Scripts of 40 to 120 events. */
const scripts = Arbitrary.array(
  Arbitrary.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: largest })),
  ),
  { minLength: 40, maxLength: 120 },
)

/** Runs per property. */
const runs = { arbitrary: { runs: 40 } }

describe("properties over generated games", () => {
  it.prop(
    "P9: a state or one refusal with its reference; runners",
    [scripts],
    ([script]) => {
      checkRows(playScript(script))
    },
    runs,
  )

  it.prop(
    "Oracle: the plain scorer agrees on every event and field",
    [scripts],
    ([script]) => {
      checkOracle(playScript(script))
    },
    runs,
  )

  it.prop(
    "Conservation: each finished half balances",
    [scripts],
    ([script]) => {
      checkBalance(playScript(script))
    },
    runs,
  )

  it.prop(
    "Batting order: completed plate appearances follow the order",
    [scripts],
    ([script]) => {
      checkBattingOrder(playScript(script))
    },
    runs,
  )
})

/** Twenty-five fixed scripts of 120 events, from the Park–Miller stream. */
const sweep = Array.from({ length: 25 }, (_, game) => {
  let seed = parkMiller(game + 7)
  return Array.from({ length: 120 }, () => {
    seed = parkMiller(seed)
    return seed % largest
  })
})

describe("the generated games reach the cases that matter", () => {
  it("several outs on a play, strands, wraps, a batter back up", () => {
    let multipleOuts = 0
    let stranded = 0
    let wrapped = 0
    let returned = 0
    for (const script of sweep) {
      const rows = playScript(script)
      checkRows(rows)
      checkOracle(rows)
      stranded += checkBalance(rows).stranded
      if (checkBattingOrder(rows) > 9) wrapped += 1
      for (const row of rows) {
        if (!Result.isSuccess(row.result)) continue
        const { after, resolution } = row.result.success
        if (outsOnPlay(resolution) > 1) multipleOuts += 1
        const thirdOut = Option.flatMap(resolution, (each) => each.thirdOut)
        const isRunnerPlay = Predicate.isTagged(
          row.event.event,
          GameEventKind.enums.RunnerPlay,
        )
        if (isRunnerPlay && Option.isSome(thirdOut)) {
          const team = batting(row.before)
          if (after.due[team] === row.before.due[team]) returned += 1
        }
      }
    }
    expect(multipleOuts).toBeGreaterThan(0)
    expect(stranded).toBeGreaterThan(0)
    expect(wrapped).toBeGreaterThan(0)
    expect(returned).toBeGreaterThan(0)
  })
})

/** Each runner's advance of one base: valid together on any bases. */
const oneBaseEach = (base: Base): EncodedOutcome =>
  base === Base.enums.First
    ? reached(Base.enums.Second)
    : base === Base.enums.Second
      ? reached(Base.enums.Third)
      : home()

/** The players a seeded state puts on each base. */
const players: Readonly<Record<Base, string>> = {
  [Base.enums.First]: "d5",
  [Base.enums.Second]: "d6",
  [Base.enums.Third]: "d7",
}

/** The bases in order. */
const baseList: ReadonlyArray<Base> = [
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

describe("P9: a play whose last outcome alone is wrong changes nothing", () => {
  const masks = Arbitrary.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3 })),
  )
  const occupancies: ReadonlyArray<ReadonlyArray<Base>> = [
    [Base.enums.First, Base.enums.Second],
    [Base.enums.First, Base.enums.Third],
    [Base.enums.Second, Base.enums.Third],
    [Base.enums.First, Base.enums.Second, Base.enums.Third],
  ]

  it.prop(
    "valid advances for every runner, then one last outcome that is wrong",
    [masks, scripts],
    ([mask, script]) => {
      const occupied = occupancies[mask] ?? []
      const outs = (script[0] ?? 0) % 3
      const bases = Object.fromEntries(
        occupied.map((base) => [base, players[base]]),
      )
      const seed = { outs, bases }
      const advances = Object.fromEntries(
        occupied.map((base) => [base, oneBaseEach(base)]),
      )
      const empty = baseList.find((base) => !occupied.includes(base))
      const last =
        empty === undefined
          ? { [Base.enums.Third]: reached(Base.enums.First) }
          : { [empty]: reached(Base.enums.Third) }
      const state = seeded(seed)
      const before = JSON.stringify(state)
      const valid = between([otherAdvance], advances)
      const broken = between([otherAdvance], { ...advances, ...last })
      expect(Result.isSuccess(step(state, at("2@A#0", valid)))).toBe(true)
      expect(Result.isFailure(step(state, at("2@A#0", broken)))).toBe(true)
      expect(JSON.stringify(state)).toBe(before)
      expect(state).toEqual(seeded(seed))
    },
    runs,
  )
})
