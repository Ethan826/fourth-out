// Claim R9: every row of the replay table of design section 7.7, with
// the resolved play and the runs, or the refusal with every field.
// Codes: "1" to "3" safe there, "H" a run that counts.
import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import type { EventRef } from "../../src/domain/effective.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { crossed, reachedAt } from "../../src/features/places.ts"
import {
  OutcomeConflictsWithAward,
  RunnersOnOneBase,
  step,
  type Inconsistency,
} from "../../src/features/step.ts"
import { home, play, reached, walk } from "../support/plays.ts"
import { codesOf, success } from "../support/resolved.ts"
import { at, seeded, type Seed } from "../support/step.ts"

const R = BatterResult.enums
const B = RunnerOrigin.enums.Batter
const { First, Second, Third } = Base.enums

/** A row: before, the play, and the codes and runs, or the refusal. */
type Row = readonly [
  string,
  Seed,
  EncodedGameEvent,
  Record<string, string> | ((event: EventRef) => Inconsistency),
  number,
]

const onFirst: Seed = { bases: { [First]: "d5" } }
const onSecond: Seed = { bases: { [Second]: "d6" } }
const secondAndThird: Seed = { bases: { [Second]: "d6", [Third]: "d7" } }
const firstAndThird: Seed = { bases: { [First]: "d5", [Third]: "d7" } }
const loaded: Seed = {
  bases: { [First]: "d5", [Second]: "d6", [Third]: "d7" },
}

/** A play by D1 with stated runners. */
const by = (result: (typeof R)[keyof typeof R], runners = {}) =>
  play(result, "d1", { runners })

const rows: ReadonlyArray<Row> = [
  [
    "runner on first, HR",
    onFirst,
    by(R.HomeRun),
    { [B]: "H", [First]: "H" },
    2,
  ],
  [
    "loaded, HR",
    loaded,
    by(R.HomeRun),
    { [B]: "H", [First]: "H", [Second]: "H", [Third]: "H" },
    4,
  ],
  [
    "runner on first, DGR",
    onFirst,
    by(R.GroundRuleDouble),
    { [B]: "2", [First]: "3" },
    0,
  ],
  [
    "runners on second and third, DGR",
    secondAndThird,
    by(R.GroundRuleDouble),
    { [B]: "2", [Second]: "H", [Third]: "H" },
    2,
  ],
  [
    "runner on first, DGR.1-H",
    onFirst,
    by(R.GroundRuleDouble, { [First]: home() }),
    (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: First,
        stated: crossed,
        awarded: reachedAt(Third),
      }),
    0,
  ],
  [
    "runner on first, DGR.1-3",
    onFirst,
    by(R.GroundRuleDouble, { [First]: reached(Third) }),
    { [B]: "2", [First]: "3" },
    0,
  ],
  [
    "runner on first, HP.1-3",
    onFirst,
    by(R.HitByPitch, { [First]: reached(Third) }),
    (event) =>
      new OutcomeConflictsWithAward({
        event,
        origin: First,
        stated: reachedAt(Third),
        awarded: reachedAt(Second),
      }),
    0,
  ],
  [
    "runner on second, W",
    onSecond,
    walk("d1"),
    { [B]: "1", [Second]: "2" },
    0,
  ],
  [
    "runner on first, W.1-3",
    onFirst,
    walk("d1", { runners: { [First]: reached(Third) } }),
    { [B]: "1", [First]: "3" },
    0,
  ],
  [
    "runners on first and third, W",
    firstAndThird,
    walk("d1"),
    { [B]: "1", [First]: "2", [Third]: "3" },
    0,
  ],
  [
    "loaded, W",
    loaded,
    walk("d1"),
    { [B]: "1", [First]: "2", [Second]: "3", [Third]: "H" },
    1,
  ],
  [
    "runner on first, S8",
    onFirst,
    by(R.Single),
    (event) =>
      new RunnersOnOneBase({ event, base: First, origins: [B, First] }),
    0,
  ],
  [
    "runner on first, S8.1-3",
    onFirst,
    by(R.Single, { [First]: reached(Third) }),
    { [B]: "1", [First]: "3" },
    0,
  ],
]

describe("claim R9: the replay table of section 7.7", () => {
  it.each(rows)("%s", (_, seed, event, expected, runs) => {
    const stepped = step(seeded(seed), at("2@A#0", event))
    if (typeof expected === "function") {
      expect(stepped).toEqual(Result.fail(expected(at("2@A#0", event).ref)))
      return
    }
    const applied = success(stepped)
    expect(codesOf(applied)).toEqual(expected)
    expect(applied.after.score[Team.enums.VisitingTeam]).toBe(runs)
  })
})
