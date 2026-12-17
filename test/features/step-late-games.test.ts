import { expect, it } from "@effect/vitest"
import { Arbitrary, Predicate, Result, Schema } from "effect"
import { Half, Team } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { uncounted } from "../support/game-checks.ts"
import type { Stepped } from "../support/games.ts"
import { randomLateGame, type LateGameCase } from "../support/late-games.ts"
import { checkScoring } from "../support/step-scoring-check.ts"

const V = Team.enums.VisitingTeam
const H = Team.enums.HomeTeam
const ended = Predicate.isTagged(GameStatusTag.enums.GameEnded)

// These seeds reach a decision with events left in the 70-event stream.
const cases: ReadonlyArray<LateGameCase> = [
  { cards: ["none", "separate"], inning: 8, score: [0, 0], seed: 121 },
  { cards: ["separate", "pitcherAsHitter"], inning: 9,
    score: [1, 0], seed: 61 },
  { cards: ["pitcherAsHitter", "none"], inning: 8, score: [0, 1], seed: 121 },
  { cards: ["none", "none"], inning: 10, score: [1, 1], seed: 16 },
  { cards: ["separate", "separate"], inning: 11, score: [0, 0], seed: 14 },
  { cards: ["pitcherAsHitter", "pitcherAsHitter"], inning: 9,
    score: [0, 0], seed: 88 },
  { cards: ["none", "none"], inning: 9, score: [0, 0], seed: 634 },
  { cards: ["separate", "separate"], inning: 9, score: [0, 0], seed: 1033 },
]

const checkPrefix = (
  prefix: ReadonlyArray<Stepped>, first: Stepped | undefined,
  { inning, score }: LateGameCase,
) => {
  expect(prefix.every(({ result }) => Result.isSuccess(result))).toBe(true)
  expect(first?.before).toMatchObject({
    inning, half: Half.enums.Top, outs: 0,
    score: { [V]: score[0], [H]: score[1] },
    status: { _tag: GameStatusTag.enums.InProgress },
  })
}

const card = Arbitrary.schema(Schema.Literals([
  "none", "separate", "pitcherAsHitter",
]))
const run = Schema.Literals([0, 1])
const innings = (minimum: number, maximum: number) =>
  Schema.Int.check(Schema.isBetween({ minimum, maximum }))
const start = Arbitrary.schema(Schema.Union([
  Schema.Tuple([innings(8, 9), run, run]),
  Schema.Tuple([innings(10, 12), run]),
]))
const seedNumber = Arbitrary.schema(innings(1, 2147483646))

it.prop("agrees with the whole-state oracle from generated late starts",
  [card, card, start, seedNumber],
  ([visitors, home, [inning, awayRuns, homeRuns], seed]) => {
    const example: LateGameCase = {
      cards: [visitors, home], inning, score: [awayRuns, homeRuns ?? awayRuns],
      seed,
    }
    const { prefix, random } = randomLateGame(example)
    checkPrefix(prefix, random[0], example)
    checkScoring([...prefix, ...random])
    const finish = random.find(({ result }) => Result.isSuccess(result) &&
      ended(result.success.after.status))
    if (finish && Result.isSuccess(finish.result)) {
      const { after } = finish.result.success
      expect(after.score[V]).not.toBe(after.score[H])
    }
  },
  { arbitrary: { runs: 8 } },
)

it("checks legal late starts and random play through and past the ending",
  () => {
    const reasons = new Set<GameEndReason>()
    let extraInning = false
    let uncountedWalkOff = false
    for (const example of cases) {
      const { prefix, random } = randomLateGame(example)
      checkPrefix(prefix, random[0], example)
      checkScoring([...prefix, ...random])
      const last = random.at(-1)
      expect(last && ended(last.before.status)).toBe(true)
      for (const { before, result } of random) {
        if (Result.isFailure(result) || ended(before.status)) continue
        const { after, resolution } = result.success
        extraInning ||= after.inning > before.inning && after.inning >= 10
        if (!ended(after.status)) continue
        reasons.add(after.status.reason)
        uncountedWalkOff ||=
          after.status.reason === GameEndReason.enums.WalkOff &&
          uncounted(resolution) > 0
      }
    }
    expect(reasons).toEqual(new Set([
      GameEndReason.enums.WalkOff, GameEndReason.enums.Regulation,
    ]))
    expect(extraInning).toBe(true)
    expect(uncountedWalkOff).toBe(true)
  })
