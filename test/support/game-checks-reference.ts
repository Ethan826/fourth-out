import { expect } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Result } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Half, Team } from "../../src/domain/game.ts"
import type { Resolution } from "../../src/domain/resolution.ts"
import type { GameState } from "../../src/domain/state.ts"
import { oracleView } from "../features/step-oracle.ts"
import type { Stepped } from "./games.ts"
import { codesOf, thirdOutView } from "./resolved.ts"
import { view } from "./step.ts"

/** The destination kind of an out. */
const Outs = DestinationKind.enums.Out

/** The origins of a play's runners, the batter first. */
const origins: ReadonlyArray<RunnerOrigin> = [
  RunnerOrigin.enums.Batter,
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** The side at bat in a state. */
const batting = (state: GameState) =>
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
const outsOnPlay = (resolution: Option.Option<Resolution>): number =>
  endingAs(resolution, DestinationKind.enums.Out)

/** The stated order of each out of a play, by origin. */
const outOrders = (resolution: Option.Option<Resolution>) =>
  Option.match(resolution, {
    onNone: () => Arr.empty(),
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

/** Asserts P9, the runner property and the third out on every row. */
export const checkRowsReference = (rows: ReadonlyArray<Stepped>) => {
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
export const checkOracleReference = (rows: ReadonlyArray<Stepped>) => {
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
