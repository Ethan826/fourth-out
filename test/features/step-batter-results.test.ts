// Design section 7.7 and task ruling 3: every batter result, stated
// bare, with the bases empty and with them loaded, against a table
// written by hand. Each row gives each runner's resolved destination
// ("1" to "3" safe there, "H" a run that counts, "X1" out at first), the
// view after the play, or the refusal with every field.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Bases, RunnerOrigins } from "../../src/domain/bases.ts"
import { BatterResults, type BatterResult } from "../../src/domain/plays.ts"
import {
  RunnerPassed,
  RunnersOnOneBase,
  step,
  type Inconsistency,
} from "../../src/features/step.ts"
import { play } from "../support/plays.ts"
import { codesOf, success } from "../support/resolved.ts"
import { at, seeded, view, type Seed } from "../support/step.ts"

const R = BatterResults
const B = RunnerOrigins.Batter
const { First, Second, Third } = Bases

/** What a row expects: the codes and the bases, score and batter after. */
interface Scored {
  readonly codes: Record<string, string>
  readonly bases: string
  readonly score: string
  readonly out: number
  readonly due: string
}

/** The reference of the play. */
type Ref = ReturnType<typeof at>["ref"]

/** A row's expectation: scored, or the refusal at "2@A#0". */
type Expected = Scored | ((event: Ref) => Inconsistency)

const empty: Seed = {}
const loaded: Seed = {
  bases: { [First]: "d5", [Second]: "d6", [Third]: "d7" },
}

/** The batter alone, then D2 due, bases as given. */
const alone = (code: string, bases: string, out = 0): Scored => ({
  codes: { [B]: code },
  bases,
  score: out === 0 && code === "H" ? "1-0" : "0-0",
  out,
  due: "d2",
})

const emptyTable: ReadonlyArray<readonly [BatterResult, Scored]> = [
  [R.FieldedOut, alone("X1", "- - -", 1)],
  [R.Strikeout, alone("X1", "- - -", 1)],
  [R.Single, alone("1", "d1 - -")],
  [R.Double, alone("2", "- d1 -")],
  [R.Triple, alone("3", "- - d1")],
  [R.HomeRun, alone("H", "- - -")],
  [R.GroundRuleDouble, alone("2", "- d1 -")],
  [R.Walk, alone("1", "d1 - -")],
  [R.IntentionalWalk, alone("1", "d1 - -")],
  [R.IntentionalWalkSignaled, alone("1", "d1 - -")],
  [R.HitByPitch, alone("1", "d1 - -")],
  [R.ReachedOnError, alone("1", "d1 - -")],
  [R.FieldersChoice, alone("1", "d1 - -")],
  [R.CatchersInterference, alone("1", "d1 - -")],
  [
    R.FoulFlyError,
    { codes: {}, bases: "- - -", score: "0-0", out: 0, due: "d1" },
  ],
]

/** Loaded: the runners stay where the result moves nobody. */
const stays = { [First]: "1", [Second]: "2", [Third]: "3" }

/** Loaded: each forced runner advances one base, one run in. */
const forcedIn = (): Scored => ({
  codes: { [B]: "1", [First]: "2", [Second]: "3", [Third]: "H" },
  bases: "d1 d5 d6",
  score: "1-0",
  out: 0,
  due: "d2",
})

/** Loaded: the batter out at first, the runners stay. */
const batterOut: Scored = {
  codes: { [B]: "X1", ...stays },
  bases: "d5 d6 d7",
  score: "0-0",
  out: 1,
  due: "d2",
}

/** Two runners on one base, the batter and the runner who stayed. */
const crowded =
  (base: typeof First | typeof Second | typeof Third) => (event: Ref) =>
    new RunnersOnOneBase({ event, base, origins: [B, base] })

const loadedTable: ReadonlyArray<readonly [BatterResult, Expected]> = [
  [R.FieldedOut, batterOut],
  [R.Strikeout, batterOut],
  [R.Single, crowded(First)],
  [R.Double, crowded(Second)],
  [R.Triple, crowded(Third)],
  [
    R.HomeRun,
    {
      codes: { [B]: "H", [First]: "H", [Second]: "H", [Third]: "H" },
      bases: "- - -",
      score: "4-0",
      out: 0,
      due: "d2",
    },
  ],
  [
    R.GroundRuleDouble,
    {
      codes: { [B]: "2", [First]: "3", [Second]: "H", [Third]: "H" },
      bases: "- d1 d5",
      score: "2-0",
      out: 0,
      due: "d2",
    },
  ],
  [R.Walk, forcedIn()],
  [R.IntentionalWalk, forcedIn()],
  [R.IntentionalWalkSignaled, forcedIn()],
  [R.HitByPitch, forcedIn()],
  [R.ReachedOnError, crowded(First)],
  [R.FieldersChoice, crowded(First)],
  [R.CatchersInterference, forcedIn()],
  [
    R.FoulFlyError,
    { codes: stays, bases: "d5 d6 d7", score: "0-0", out: 0, due: "d1" },
  ],
]

/** Asserts one row: the bare result by D1 on the seeded state. */
const expectRow = (seed: Seed, result: BatterResult, expected: Expected) => {
  const event = at("2@A#0", play(result, "d1"))
  const stepped = step(seeded(seed), event)
  if (typeof expected === "function") {
    expect(stepped).toEqual(Result.fail(expected(event.ref)))
    return
  }
  const applied = success(stepped)
  expect(codesOf(applied)).toEqual(expected.codes)
  expect(view(applied.after)).toMatchObject({
    bases: expected.bases,
    score: expected.score,
    out: expected.out,
    due: expected.due,
  })
}

describe("section 7.7: every batter result, bases empty", () => {
  it.each(emptyTable)("%s", (result, expected) => {
    expectRow(empty, result, expected)
  })

  it("covers every batter result once", () => {
    expect(emptyTable.map(([result]) => result).sort()).toEqual(
      Object.values(R).sort(),
    )
  })
})

describe("section 7.7: every batter result, bases loaded", () => {
  it.each(loadedTable)("%s", (result, expected) => {
    expectRow(loaded, result, expected)
  })

  it("covers every batter result once", () => {
    expect(loadedTable.map(([result]) => result).sort()).toEqual(
      Object.values(R).sort(),
    )
  })

  it("a bare double with a runner on first passes him", () => {
    const event = at("2@A#0", play(R.Double, "d1"))
    const refusal = new RunnerPassed({
      event: event.ref,
      origin: B,
      passed: First,
    })
    expect(step(seeded({ bases: { [First]: "d5" } }), event)).toEqual(
      Result.fail(refusal),
    )
  })
})
