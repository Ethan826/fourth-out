import { expect } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import type { Resolution } from "../../src/domain/resolution.ts"
import { ReachedOnTag, type GameState } from "../../src/domain/state.ts"
import { oracleView } from "../features/step-oracle.ts"
import type { Stepped } from "./games.ts"
import { codesOf, thirdOutView } from "./resolved.ts"
import { view } from "./step.ts"

/** The destination kind of an out. */
const Outs = DestinationKind.enums.Out
const endedGame = Predicate.isTagged(GameStatusTag.enums.GameEnded)

/** The origins of a play's runners, the batter first. */
const origins: ReadonlyArray<RunnerOrigin> = [
  RunnerOrigin.enums.Batter,
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** The side at bat in a state. */
export const batting = (state: GameState) =>
  state.half === Half.enums.Top ? Team.enums.VisitingTeam : Team.enums.HomeTeam

/** The players on base. */
const onBase = (state: GameState) =>
  [Base.enums.First, Base.enums.Second, Base.enums.Third].flatMap((base) =>
    Option.toArray(state.bases[base]).map((each) => each.player),
  )

/** Whether an event is a play: a batter play or a runner play. */
const isPlay = (row: Stepped) =>
  Predicate.isTagged(row.event.event, GameEventKind.enums.BatterPlay) ||
  Predicate.isTagged(row.event.event, GameEventKind.enums.RunnerPlay)

/** How many of a play's resolved outcomes end with a destination kind. */
const endingAs = (
  resolution: Option.Option<Resolution>,
  kind: typeof DestinationKind.enums.Out | typeof DestinationKind.enums.Reached,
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
  endingAs(resolution, DestinationKind.enums.Out)

/** The stated order of each out of a play, by origin. */
const outOrders = (resolution: Option.Option<Resolution>) =>
  Option.match(resolution, {
    onNone: () => [],
    onSome: (each) =>
      origins.flatMap((origin) =>
        Option.toArray(each.play.outcomes[origin])
          .filter((one) => Predicate.isTagged(one.destination, Outs))
          .map((one) => {
            const stated = Option.getOrUndefined(one.stated)
            const order =
              stated !== undefined && "order" in stated
                ? Option.getOrUndefined(stated.order)
                : undefined
            return [origin, order] as const
          }),
      ),
  })

/**
 * Asserts the third out's runner and kind (coordinator ruling R1, items
 * 7 and 9; task ruling 8): the runner is some exactly when the play has
 * one out or states an order, and then it is the out ordered last; the
 * kind is none only on a play with several outs and no order.
 */
const checkThirdOut = (resolution: Option.Option<Resolution>) => {
  const thirdOut = Option.flatMap(resolution, (each) => each.thirdOut)
  const orders = outOrders(resolution)
  const ordered =
    orders.length > 0 && orders.every(([, order]) => order !== undefined)
  Option.map(thirdOut, (each) => {
    const outs = outsOnPlay(resolution)
    expect(Option.isSome(each.origin)).toBe(outs === 1 || ordered)
    if (ordered) {
      const last = [...orders].sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]
      expect(each.origin).toEqual(Option.fromNullishOr(last?.[0]))
    }
    if (Option.isNone(each.kind)) expect(outs > 1 && !ordered).toBe(true)
  })
}

/** The crossings of a play that did not count. */
export const uncounted = (resolution: Option.Option<Resolution>): number =>
  Option.match(resolution, {
    onNone: () => 0,
    onSome: (each) =>
      origins.filter((origin) =>
        Option.exists(
          each.play.outcomes[origin],
          (one) =>
            Predicate.isTagged(one.destination, DestinationKind.enums.Home) &&
            !one.destination.counted,
        ),
      ).length,
  })

/** Whether an event is a foul-fly error, which completes no appearance. */
export const isFoulFlyError = (row: Stepped) =>
  Predicate.isTagged(row.event.event, GameEventKind.enums.BatterPlay) &&
  row.event.event.result === BatterResult.enums.FoulFlyError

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

/**
 * Asserts the plain scorer agrees with the step after every event: the
 * state's fields, and on a play each runner's resolved destination,
 * which crossings count, and the third out's runner and kind
 * (coordinator ruling R1, item 8).
 */
export const checkOracle = (rows: ReadonlyArray<Stepped>) => {
  for (const row of rows) {
    expect([row.event.ref, Result.isSuccess(row.result)]).toEqual([
      row.event.ref,
      row.plainAfter !== undefined,
    ])
    if (Result.isSuccess(row.result) && row.plainAfter !== undefined) {
      const applied = row.result.success
      expect(applied.after.status).toEqual(row.plainAfter.status)
      const orders = row.ordersBefore
      expect(view(applied.after)).toEqual(oracleView(row.plainAfter, orders))
      const play = Option.isSome(applied.resolution)
        ? { codes: codesOf(applied), thirdOut: thirdOutView(applied) }
        : undefined
      const plain = row.plainAfter.play
      expect([row.event.ref, play]).toEqual([row.event.ref, plain])
    }
  }
}

/** A half-inning's tally while it is open. */
interface Tally {
  completed: number
  runs: number
  crossed: number
  placed: number
}

/** An empty tally. */
const noTally = (placed = 0): Tally =>
  ({ completed: 0, runs: 0, crossed: 0, placed })

/** The one opening runner carried into a half (OBR 7.01(b)(2)). */
const placedAtOpening = (state: GameState): number =>
  Option.exists(state.bases[Base.enums.Second], ({ reachedOn }) =>
    Predicate.isTagged(reachedOn, ReachedOnTag.enums.PlacedOnBase)) ? 1 : 0

/**
 * Asserts the balance of every finished half (claim R8, property P10):
 * completed appearances plus placement equal runs, outs, runners left
 * and uncounted crossings, even when the game ends short of three outs.
 */
export const checkBalance = (rows: ReadonlyArray<Stepped>) => {
  let tally = noTally()
  let finished = 0
  let stranded = 0
  let crossed = 0
  for (const row of rows) {
    if (endedGame(row.before.status) || !Result.isSuccess(row.result)) continue
    const { after, resolution } = row.result.success
    const team = batting(row.before)
    const isBatterPlay = Predicate.isTagged(row.event.event,
      GameEventKind.enums.BatterPlay)
    if (isBatterPlay && !isFoulFlyError(row)) tally.completed += 1
    tally.runs += after.score[team] - row.before.score[team]
    tally.crossed += uncounted(resolution)
    const changedHalf = after.half !== row.before.half
    if (changedHalf || endedGame(after.status)) {
      const left = changedHalf
        ? endingAs(resolution, DestinationKind.enums.Reached)
        : onBase(after).length
      const outs = changedHalf ? 3 : after.outs
      expect(tally.completed + tally.placed).toBe(
        tally.runs + outs + left + tally.crossed,
      )
      finished += 1
      stranded += left
      crossed += tally.crossed
      tally = noTally(changedHalf ? placedAtOpening(after) : 0)
    }
  }
  return { finished, stranded, crossed }
}

/**
 * Asserts that each team's batters complete plate appearances in order,
 * none skipped. Returns the longer team's count.
 */
export const checkBattingOrder = (rows: ReadonlyArray<Stepped>) => {
  const completed = [0, 0]
  for (const row of rows) {
    const event = row.event.event
    const isBatterPlay = Predicate.isTagged(
      event,
      GameEventKind.enums.BatterPlay,
    )
    if (Result.isSuccess(row.result) && isBatterPlay && !isFoulFlyError(row)) {
      const index = row.plainBefore.top ? 0 : 1
      const count = completed[index] ?? 0
      const slot = count % row.ordersBefore[index].length
      expect(row.before.due[batting(row.before)]).toBe(slot + 1)
      expect(event.assertedBatter).toBe(row.ordersBefore[index][slot])
      completed[index] = count + 1
    }
  }
  return Math.max(...completed)
}
