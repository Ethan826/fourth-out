import { assert, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type EncodedGameEvent } from
  "../../src/domain/events.ts"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { PlayInconsistentWithPitch } from "../../src/features/step.ts"
import { checkOracle } from "../support/game-checks.ts"
import { playScript } from "../support/games.ts"
import { ball, play, strike, thrown } from "../support/plays.ts"
import { expectRefusal } from "../support/refusal-cases.ts"
import { applied, at, played, view, type Seed } from "../support/step.ts"

const R = BatterResult.enums
const P = PitchOutcome.enums
const Pending = PendingResult.enums
const { First, Second, Third } = Base.enums
const interference = play(R.CatchersInterference, "d1")
const inPlay = thrown(P.InPlay)

it.each([
  { outcome: P.InPlay, pitches: [strike, strike, ball], count: "1-2" },
  { outcome: P.InPlayOnPitchout, pitches: [strike, strike, ball],
    count: "1-2" },
  { outcome: P.InPlay, pitches: [thrown(P.Unknown)], count: "?" },
])("applies interference after $outcome at $count", (item) => {
  const before = played({}, ...item.pitches, thrown(item.outcome))
  expect(view(before).count).toBe(item.count)
  expect(before.plateAppearance.pending).toBe(Pending.BallInPlay)
  const result = applied(before, at("10@A#0", interference))
  expect(view(result.after)).toEqual({
    inn: "T1", out: 0, bases: "d1 - -", score: "0-0", due: "d2", count: "0-0",
  })
  expect(result.after.plateAppearance.firstEvent).toEqual(Option.none())
  expect(result.after.plateAppearance.pending).toBe(Pending.Open)
})

it.each<readonly [string, Seed, string, string]>([
  ["runner on first", { bases: { [First]: "d5" } }, "d1 d5 -", "0-0"],
  ["bases loaded", { bases: { [First]: "d5", [Second]: "d6", [Third]: "d7" } },
    "d1 d5 d6", "1-0"],
  ["runner on second", { bases: { [Second]: "d6" } }, "d1 d6 -", "0-0"],
])("awards interference after in play with %s", (_, seed, bases, score) => {
  const state = played(seed, inPlay, interference)
  expect(view(state)).toEqual({
    inn: "T1", out: 0, bases, score, due: "d2", count: "0-0",
  })
})

it("applies interference with no pitch", () => {
  expect(view(played({}, interference))).toMatchObject({
    bases: "d1 - -", due: "d2", count: "0-0",
  })
})

it.each<readonly [PendingResult, ReadonlyArray<EncodedGameEvent>]>([
  [Pending.FourthBall, [ball, ball, ball, ball]],
  [Pending.ThirdStrike, [strike, strike, strike]],
  [Pending.PitchHitBatter, [thrown(P.HitBatter)]],
])("refuses interference after %s", (pending, pitches) => {
  expectRefusal({
    seed: {}, events: [...pitches, interference],
    refusal: (event) => new PlayInconsistentWithPitch({
      event, pending, result: R.CatchersInterference,
    }),
  })
})

it.each([R.IntentionalWalkSignaled, R.FoulFlyError])(
  "still refuses %s after a ball in play", (result) => {
    expectRefusal({
      seed: {}, events: [inPlay, play(result, "d1")],
      refusal: (event) => new PlayInconsistentWithPitch({
        event, pending: Pending.BallInPlay, result,
      }),
    })
  },
)

it("the generated interference after in play agrees with the oracle", () => {
  const rows = playScript([144, 71])
  const [pitch, batterPlay] = rows
  assert(pitch !== undefined && batterPlay !== undefined)
  expect(pitch.event.event).toMatchObject({
    _tag: GameEventKind.enums.Pitch, outcome: P.InPlay,
  })
  expect(batterPlay.event.event).toMatchObject({
    _tag: GameEventKind.enums.BatterPlay, result: R.CatchersInterference,
  })
  expect(batterPlay.before.plateAppearance.pending).toBe(Pending.BallInPlay)
  expect(Result.isSuccess(batterPlay.result)).toBe(true)
  checkOracle(rows)
})
