import { expect, it } from "@effect/vitest"
import { Arbitrary, Option, Predicate, Result, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import { checkBalance, checkOracle, checkRows, uncounted } from
  "../support/game-checks.ts"
import type { Stepped } from "../support/games.ts"
import { lateGame } from "../support/late-games.ts"
import { actualState, expectedState } from "./step-oracle-snapshot.ts"

const H = Team.enums.HomeTeam
const V = Team.enums.VisitingTeam
const K = GameEventKind.enums
const reasons = GameEndReason.enums
const gameEnded = Predicate.isTagged(GameStatusTag.enums.GameEnded)
const homeRun = (event: Stepped["event"]["event"]) =>
  Predicate.isTagged(event, K.BatterPlay) &&
  event.result === BatterResult.enums.HomeRun

const checkEnding = (row: Stepped) => {
  const beforeEnded = gameEnded(row.before.status)
  if (beforeEnded) {
    if (Result.isSuccess(row.result)) {
      expect(row.result.success.after).toBe(row.before)
      expect(row.event.event).toMatchObject({ _tag: K.Comment })
    } else {
      expect(row.result.failure).toMatchObject({ _tag: "EventAfterGameEnded" })
    }
    return
  }
  if (!Result.isSuccess(row.result)) return
  const { after } = row.result.success
  if (after.half !== row.before.half) {
    const placed = Option.exists(after.bases[Base.enums.Second], (runner) =>
      Predicate.isTagged(runner.reachedOn, ReachedOnTag.enums.PlacedOnBase))
    expect(placed).toBe(after.inning >= 10)
  }
  if (!gameEnded(after.status)) return
  expect(after.score[H]).not.toBe(after.score[V])
  if (after.status.reason === reasons.WalkOff && !homeRun(row.event.event)) {
    expect(after.score[H] - after.score[V]).toBe(1)
  }
}

const seed = Arbitrary.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000 })),
)

for (let run = 1; run <= 3; run += 1) {
  it.prop(`P10 and both oracle checks through generated endings (${String(run)} of 3)`,
    [seed, Arbitrary.array(seed, { minLength: 2, maxLength: 6 })],
    ([number, tail]) => {
      const rows = lateGame(number, tail)
      expect(rows.some(({ before }) => gameEnded(before.status))).toBe(true)
      checkRows(rows)
      checkBalance(rows)
      checkOracle(rows)
      for (const row of rows) {
        checkEnding(row)
        if (Result.isSuccess(row.result) && row.scoredAfter !== undefined) {
          expect(actualState(row.result.success.after))
            .toEqual(expectedState(row.scoredAfter))
        }
      }
    },
    { arbitrary: { runs: 6 } },
  )
}

it("generates each ending, call refusal, and placed runner outcome", () => {
  const rows = [0, 1, 2, 3, 7].flatMap((seed) => lateGame(seed))
  const endings = new Set<GameEndReason>()
  const refused = new Set<string>()
  const innings = new Set<number>()
  let homer = false
  let laterCrossing = false
  let calledWithRunner = false
  let choseRunner = false
  for (const { before, event, result } of rows) {
    if (Result.isFailure(result)) {
      refused.add(result.failure.constructor.name)
      continue
    }
    const { after, resolution } = result.success
    innings.add(after.inning)
    if (Predicate.isTagged(event.event, K.PlacedRunner)) choseRunner = true
    if (gameEnded(before.status) || !gameEnded(after.status)) continue
    endings.add(after.status.reason)
    if (after.status.reason === reasons.WalkOff) {
      homer ||= homeRun(event.event)
      laterCrossing ||= uncounted(resolution) > 0
    }
    if (after.status.reason === reasons.Called) {
      calledWithRunner ||= Option.isSome(after.bases[Base.enums.First])
    }
  }
  expect(endings).toEqual(new Set(Object.values(reasons)))
  expect([...refused]).toEqual(expect.arrayContaining([
    "CallBeforePlay", "GameNotYetOfficial", "CalledGameTied",
    "CalledWithVisitorsLeadUnanswered", "PlacedRunnerNotAllowed",
  ]))
  expect([...innings]).toEqual(expect.arrayContaining([10, 11]))
  expect([homer, laterCrossing, calledWithRunner, choseRunner])
    .toEqual([true, true, true, true])
})
