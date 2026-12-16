// The checks the step's properties make on a generated game's rows
// (claim R4, property P9, and the task's Runners, Conservation, Batting
// order and Oracle rows; coordinator ruling R1, items 7 and 10).
import { expect } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import {
  Bases,
  DestinationKinds,
  RunnerOrigins,
  type RunnerOrigin,
} from "../../src/domain/bases.ts"
import { GameEventKinds } from "../../src/domain/events.ts"
import { Halves, Teams } from "../../src/domain/game.ts"
import type { Resolution } from "../../src/domain/resolution.ts"
import type { GameState } from "../../src/domain/state.ts"
import { oracleView } from "../features/step-oracle.ts"
import { orders, type Stepped } from "./games.ts"
import { view } from "./step.ts"

/** The origins of a play's runners, the batter first. */
const origins: ReadonlyArray<RunnerOrigin> = [
  RunnerOrigins.Batter,
  Bases.First,
  Bases.Second,
  Bases.Third,
]

/** The side at bat in a state. */
export const batting = (state: GameState) =>
  state.half === Halves.Top ? Teams.VisitingTeam : Teams.HomeTeam

/** The players on base. */
const onBase = (state: GameState) =>
  [Bases.First, Bases.Second, Bases.Third].flatMap((base) =>
    Option.toArray(state.bases[base]).map((each) => each.player),
  )

/** Whether an event is a play: a batter play or a runner play. */
const isPlay = (row: Stepped) =>
  Predicate.isTagged(row.event.event, GameEventKinds.BatterPlay) ||
  Predicate.isTagged(row.event.event, GameEventKinds.RunnerPlay)

/** How many of a play's resolved outcomes end with a destination kind. */
const endingAs = (
  resolution: Option.Option<Resolution>,
  kind: typeof DestinationKinds.Out | typeof DestinationKinds.Reached,
): number =>
  Option.match(resolution, {
    onNone: () => 0,
    onSome: (each) =>
      origins.filter((origin) =>
        Option.exists(each.play.outcomes[origin], (one) =>
          Predicate.isTagged(one.destination, kind),
        ),
      ).length,
  })

/** The outs a play makes, from its resolved outcomes. */
export const outsOnPlay = (resolution: Option.Option<Resolution>): number =>
  endingAs(resolution, DestinationKinds.Out)

/**
 * Asserts the third out's runner (coordinator ruling R1, item 7): some
 * exactly when the play makes one out.
 */
const checkThirdOut = (resolution: Option.Option<Resolution>) => {
  const thirdOut = Option.flatMap(resolution, (each) => each.thirdOut)
  Option.map(thirdOut, (each) => {
    expect(Option.isSome(each.origin)).toBe(outsOnPlay(resolution) === 1)
  })
}

/** Asserts P9, the runner property and the third out on every row. */
export const checkRows = (rows: ReadonlyArray<Stepped>) => {
  for (const row of rows) {
    expect(row.givenAfter).toBe(row.givenBefore)
    Result.match(row.result, {
      onFailure: (refusal) => {
        expect(refusal.event).toEqual(row.event.ref)
      },
      onSuccess: ({ after, resolution }) => {
        expect(Option.isSome(resolution)).toBe(isPlay(row))
        const players = onBase(after)
        expect(new Set(players).size).toBe(players.length)
        const order: ReadonlyArray<string> = after.lineups[batting(after)].slots
        for (const player of players) expect(order).toContain(player)
        checkThirdOut(resolution)
      },
    })
  }
}

/** Asserts the plain scorer agrees with the step after every event. */
export const checkOracle = (rows: ReadonlyArray<Stepped>) => {
  for (const row of rows) {
    expect([row.event.ref, Result.isSuccess(row.result)]).toEqual([
      row.event.ref,
      row.plainAfter !== undefined,
    ])
    if (Result.isSuccess(row.result) && row.plainAfter !== undefined) {
      expect(view(row.result.success.after)).toEqual(
        oracleView(row.plainAfter, orders),
      )
    }
  }
}

/** A half-inning's tally while it is open. */
interface Tally {
  completed: number
  runs: number
}

/**
 * Asserts the balance of every finished half (claim R8, adapted to T04):
 * the batters who completed a plate appearance equal runs, outs and the
 * runners the last play left on base; a batter left at the plate counts
 * in none of them. Returns what the game showed, for the coverage check.
 */
export const checkBalance = (rows: ReadonlyArray<Stepped>) => {
  let tally: Tally = { completed: 0, runs: 0 }
  let finished = 0
  let stranded = 0
  for (const row of rows) {
    if (!Result.isSuccess(row.result)) continue
    const { after, resolution } = row.result.success
    const team = batting(row.before)
    if (Predicate.isTagged(row.event.event, GameEventKinds.BatterPlay)) {
      tally.completed += 1
    }
    tally.runs += after.score[team] - row.before.score[team]
    const thirdOut = Option.flatMap(resolution, (each) => each.thirdOut)
    if (Option.isSome(thirdOut)) {
      const left = endingAs(resolution, DestinationKinds.Reached)
      expect(tally.completed).toBe(tally.runs + 3 + left)
      finished += 1
      stranded += left
      tally = { completed: 0, runs: 0 }
    }
  }
  return { finished, stranded }
}

/**
 * Asserts that each team's batters complete plate appearances in order,
 * none skipped. Returns the longer team's count.
 */
export const checkBattingOrder = (rows: ReadonlyArray<Stepped>) => {
  const seen: Record<string, Array<string>> = {
    [Teams.VisitingTeam]: [],
    [Teams.HomeTeam]: [],
  }
  for (const row of rows) {
    const event = row.event.event
    const isBatterPlay = Predicate.isTagged(event, GameEventKinds.BatterPlay)
    if (Result.isSuccess(row.result) && isBatterPlay) {
      seen[batting(row.before)]?.push(event.assertedBatter)
    }
  }
  const [detroit, baltimore] = orders
  const visitors = seen[Teams.VisitingTeam] ?? []
  const home = seen[Teams.HomeTeam] ?? []
  const expected = (order: ReadonlyArray<string>, count: number) =>
    Array.from({ length: count }, (_, index) => order[index % order.length])
  expect(visitors).toEqual(expected(detroit, visitors.length))
  expect(home).toEqual(expected(baltimore, home.length))
  return Math.max(visitors.length, home.length)
}
