import { expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { Half } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import type { Applied } from "../../src/domain/state.ts"
import {
  balk, ball, between, caughtStealing, home, onPitch, out, play, strikeout,
  stolenBase, walk, wildPitch,
} from "../support/plays.ts"
import { lastApplied, played, view, type Seed } from "../support/step.ts"

const { First, Second, Third } = Base.enums
const { Batter } = RunnerOrigin.enums
const R = BatterResult.enums
const bottom = { inning: 9, half: Half.enums.Bottom }
const loaded = { [First]: "b2", [Second]: "b3", [Third]: "b6" }
const progress = { _tag: GameStatusTag.enums.InProgress }
const ended = (reason: GameEndReason) =>
  ({ _tag: GameStatusTag.enums.GameEnded, reason })
const walkOff = ended(GameEndReason.enums.WalkOff)
const regulation = ended(GameEndReason.enums.Regulation)

const crossing = (result: Applied, origin: RunnerOrigin) =>
  Option.flatMap(result.resolution, ({ play }) =>
    Option.flatMap(play.outcomes[origin], ({ destination }) =>
      Predicate.isTagged(destination, DestinationKind.enums.Home)
        ? Option.some(destination.counted) : Option.none()))

const scoring = (
  result: Applied, inn: string, outCount: number, score: string,
  status: typeof progress | ReturnType<typeof ended>,
  flags: ReadonlyArray<readonly [RunnerOrigin, boolean]>,
) => {
  expect(view(result.after)).toMatchObject({ inn, out: outCount, score })
  expect(result.after.status).toEqual(status)
  expect(flags.map(([origin]) => crossing(result, origin))).toEqual(
    flags.map(([, counted]) => Option.some(counted)),
  )
}

it.each([
  [8, "B8", 0, progress],
  [9, "T9", 3, regulation],
])("finishes the top of inning %i with home ahead", (inning, inn, outs, s) => {
  const state = played({ inning, outs: 2, score: [0, 1] }, strikeout("d1"))
  expect(view(state)).toMatchObject({ inn, out: outs, score: "0-1" })
  expect(state.status).toEqual(s)
})

it.each([
  [9, 0, "T10", 0, "- d9 -", progress],
  [9, 1, "B9", 3, "- - -", regulation],
  [10, 1, "B10", 3, "- - -", regulation],
])("finishes the bottom of inning %i with %i visitors' runs",
  (inning, runs, inn, outs, bases, status) => {
    const seed: Seed = { ...bottom, inning, outs: 2, score: [runs, 0] }
    const state = played(seed, strikeout("bumba001"))
    expect(view(state)).toMatchObject({ inn, out: outs, bases })
    expect(state.status).toEqual(status)
  })

it("plays the bottom of the tenth when the visitors lead", () => {
  const state = played({ inning: 10, outs: 2, score: [1, 0] }, strikeout("d1"))
  expect(view(state)).toMatchObject({ inn: "B10", out: 0, score: "1-0" })
  expect(state.status).toEqual(progress)
})

it("counts only the first crossing on a bases-loaded walk-off single", () => {
  const result = lastApplied({ ...bottom, bases: loaded },
    play(R.Single, "bumba001", {
      runners: { [First]: home(), [Second]: home(), [Third]: home() },
    }))
  scoring(result, "B9", 0, "0-1", walkOff,
    [[Third, true], [Second, false], [First, false]])
  expect(view(result.after)).toMatchObject({ bases: "bumba001 - -", due: "b2" })
})

it("counts all four crossings on a walk-off grand slam", () => {
  const result = lastApplied({ ...bottom, bases: loaded },
    play(R.HomeRun, "bumba001"))
  scoring(result, "B9", 0, "0-4", walkOff,
    [[Third, true], [Second, true], [First, true], [Batter, true]])
})

it.each([[false, "0-2"], [true, "0-1"]])(
  "scores a walk-off home run with inside-the-park mark %s",
  (inside, score) => {
    const result = lastApplied({ ...bottom, bases: { [First]: "b2" } },
      play(R.HomeRun, "bumba001", {
        marks: inside ? [PlayMark.enums.InsideTheParkHomeRun] : [],
      }))
    scoring(result, "B9", 0, score, walkOff, [[First, true], [Batter, !inside]])
  },
)

it.each([[false, "0-3", 0], [true, "0-1", 1]])(
  "scores a home run with two aboard and the batter out %s",
  (batterOut, score, outs) => {
    const result = lastApplied({
      ...bottom, bases: { [First]: "b2", [Second]: "b3" },
    }, play(R.HomeRun, "bumba001", {
      runners: batterOut ? { [Batter]: out(Second) } : {},
    }))
    scoring(result, "B9", outs, score, walkOff,
      [[Second, true], [First, !batterOut]])
    expect(crossing(result, Batter)).toEqual(
      batterOut ? Option.none() : Option.some(true),
    )
  },
)

it.each([[1, "1-2", walkOff], [2, "2-2", progress]])(
  "scores a two-run double when home trails by %i",
  (runs, score, status) => {
    const result = lastApplied({
      ...bottom, score: [runs, 0], bases: { [Second]: "b3", [Third]: "b6" },
    }, play(R.Double, "bumba001", {
      runners: { [Second]: home(2), [Third]: home(1) },
    }))
    scoring(result, "B9", 0, score, status, [[Third, true], [Second, true]])
  },
)

it.each([
  [false, 1, "B9", 3, "0-1", walkOff, true],
  [false, 2, "T10", 0, "0-0", progress, false],
  [true, 1, "T10", 0, "0-0", progress, false],
])("scores a force %s with the crossing at order %i",
  (force, order, inn, outs, score, status, counted) => {
    const seed = { ...bottom, outs: 2, bases: { [First]: "b2", [Third]: "b6" } }
    const runners = {
      [First]: out(Second, { order: 3 - order }),
      [Third]: home(order),
    }
    const result = force
      ? lastApplied(seed, play(R.FieldersChoice, "bumba001", { runners }))
      : lastApplied(seed, ball, onPitch([caughtStealing(Second)], runners))
    scoring(result, inn, outs, score, status, [[Third, counted]])
  })

it.each([
  [1, "B9", 2, "0-1", walkOff, true],
  [2, "T10", 0, "0-0", progress, false],
])("scores the bases-loaded walk when the batter is out with %i away",
  (outs, inn, afterOuts, score, status, counted) => {
    const result = lastApplied({ ...bottom, outs, bases: loaded },
      walk("bumba001", {
        runners: { [Third]: home(1), [Batter]: out(First, { order: 2 }) },
      }))
    scoring(result, inn, afterOuts, score, status, [[Third, counted]])
  })

it.each<readonly [string, ReadonlyArray<EncodedGameEvent>]>([
  ["wild pitch", [ball, onPitch([wildPitch], { [Third]: home() })]],
  ["balk advance", [between([balk])]],
  ["steal", [ball, onPitch([stolenBase(PlateBase.enums.HomePlate)])]],
])("scores the winning run on a %s from the ninth", (_, plays) => {
  const seed = { ...bottom, bases: { [Third]: "b6" } }
  scoring(lastApplied(seed, ...plays), "B9", 0, "0-1", walkOff, [[Third, true]])
  scoring(lastApplied({ ...seed, inning: 8 }, ...plays),
    "B8", 0, "0-1", progress, [[Third, true]])
})

it.each([
  [1, "B9", 2, "0-1", walkOff, true],
  [2, "T10", 0, "0-0", progress, false],
])("scores the bases-loaded hit batter with %i away",
  (outs, inn, afterOuts, score, status, counted) => {
    const result = lastApplied({ ...bottom, outs, bases: loaded },
      play(R.HitByPitch, "bumba001", {
        runners: { [Third]: home(1), [Batter]: out(First, { order: 2 }) },
      }))
    scoring(result, inn, afterOuts, score, status, [[Third, counted]])
  })
