// T08a5 ruling 3: on a play whose outs end the half, a runner Chadwick
// keeps on his base beside a runner forced onto it is left unstated and
// counted as forcedRunnerLeft, once per runner; the step keeps him there.
// A written advance is stated from the text, and off the third out the
// translation and the refusal are as before. Ruling 5: the report says
// so. And the export writes no advance for him and re-imports the play.
import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Option, Record as Rec, Result, String } from "effect"
import { Base, DestinationKind, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { prepareOriginal } from "../../tools/chadwick/export-check.ts"
import { checkGame } from "../../tools/chadwick/game.ts"
import { outcomesFor } from "../../tools/chadwick/outcomes.ts"
import { applyPlay } from "../../tools/chadwick/play.ts"
import type { Counts } from "../../tools/chadwick/problem.ts"
import type { Replay } from "../../tools/chadwick/replay.ts"
import { report } from "../../tools/chadwick/report.ts"
import { recordsOf } from "./export-fixtures.ts"
import { leftGame } from "./left-game.ts"
import { withRunners } from "./text-fixtures.ts"

const origins = RunnerOrigin.enums
const { First, Third } = Base.enums
const reachedAt = (base: Base) =>
  ({ _tag: DestinationKind.enums.Reached, base })

/** A force play's row and its outcomes, then the replay's result. */
const forcing = (
  bases: ReadonlyArray<number>, outs: number, text: string,
  destinations: Record<string, string>,
) => {
  const { replay, cursor, before } = withRunners(bases, outs)
  const input = { ...before, EVENT_CD: "19", BAT_DEST_ID: "1",
    BATTEDBALL_CD: "G", PITCH_SEQ_TX: "X", ...destinations }
  const counts: Counts = Rec.empty()
  const outcomes = outcomesFor(input, text, true, counts)
  assert(Result.isSuccess(outcomes))
  const problem = applyPlay(replay, cursor, input, text, Rec.empty())
  return { outcomes: outcomes.success, counts, problem, replay }
}

it("keeps the stated stay of an unaffected runner on third", () => {
  const played = forcing([3, 2, 1], 2, "5(2)/FO/G56",
    { RUN1_DEST_ID: "1", RUN2_DEST_ID: "0", RUN3_DEST_ID: "3" })
  expect(played.outcomes).not.toHaveProperty(origins.First)
  expect(played.outcomes[origins.Third]).toMatchObject(reachedAt(Third))
  expect(played.outcomes[origins.Batter]).toMatchObject(reachedAt(First))
  expect(played.counts.forcedRunnerLeft).toBe(1)
  expect(played.problem).toBeUndefined()
  expect(played.replay.state.outs).toBe(0)
})

it("leaves each forced runner behind 5(3)/FO unstated, counted per runner",
  () => {
    const played = forcing([3, 2, 1], 2, "5(3)/FO",
      { RUN1_DEST_ID: "1", RUN2_DEST_ID: "2", RUN3_DEST_ID: "0" })
    expect(Object.keys(played.outcomes).sort())
      .toEqual([origins.Batter, origins.Third].sort())
    expect(played.counts.forcedRunnerLeft).toBe(2)
    expect(played.problem).toBeUndefined()
    expect(played.replay.state.outs).toBe(0)
  })

it("handles a one-out 5(2)2(3)/GDP/G5.B-1 that ends the half", () => {
  const played = forcing([3, 2, 1], 1, "5(2)2(3)/GDP/G5.B-1",
    { RUN1_DEST_ID: "1", RUN2_DEST_ID: "0", RUN3_DEST_ID: "0", DP_FL: "T" })
  expect(played.outcomes).not.toHaveProperty(origins.First)
  expect(played.counts.forcedRunnerLeft).toBe(1)
  expect(played.problem).toBeUndefined()
  expect(played.replay.state.outs).toBe(0)
})

it("keeps today's translation and refusal off the third out", () => {
  const played = forcing([2, 1], 1, "5(2)/FO/G56",
    { RUN1_DEST_ID: "1", RUN2_DEST_ID: "0" })
  expect(played.outcomes[origins.First]).toMatchObject(reachedAt(First))
  expect(played.counts).not.toHaveProperty("forcedRunnerLeft")
  expect(played.problem).toBe("stepRefused:RunnersOnOneBase")
})

/** Check the synthetic game, then prepare its export. */
const exported = (forced: Record<string, string>, advance: string) => {
  const { events, rows } = leftGame(forced, advance)
  const game = recordsOf(events)
  let played: Option.Option<Replay> = Option.none()
  const checked = checkGame(game, rows, 2023, (replay) => {
    played = Option.some(replay)
  })
  const prepared = prepareOriginal(game, checked,
    Option.getOrUndefined(played), events.split("\n"))
  assert(Result.isSuccess(prepared), JSON.stringify(checked.kind))
  const line = prepared.success.text.split("\n")
    .find((each) => each.startsWith("play,1,0,v5,"))
  return { checked, line, leftOut: prepared.success.export.projection.leftOut }
}

it("replays the game, and exports the play with no advance from first",
  () => {
    const { checked, line, leftOut } = exported(Rec.empty(), String.empty)
    expect(checked.kind).toBe("agrees")
    expect(checked.counts.forcedRunnerLeft).toBe(1)
    expect(line).toBeDefined()
    expect(line).not.toContain("1-")
    expect(leftOut.map(({ reason }) => reason))
      .not.toContain(LeftOutReason.enums.ReimportRefused)
    expect(leftOut).toEqual(Arr.empty())
  })

it("states a written advance from the text, with no count", () => {
  const { checked, line, leftOut } = exported({ RUN1_DEST_ID: "2" }, ".1-2")
  expect(checked.kind).toBe("agrees")
  expect(checked.counts).not.toHaveProperty("forcedRunnerLeft")
  expect(line).toContain("1-2")
  expect(leftOut).toEqual(Arr.empty())
})

it("describes the runner left unstated in the report", () => {
  const rendered = report(Arr.empty(), "2023", "0.12.0")
  expect(rendered).toContain("Section 7.7 defaults are " +
    "checked for third-out stays and where the step refuses a stated outcome.")
  expect(rendered).toContain("is left unstated, counted as forcedRunnerLeft")
  expect(rendered).toContain("keeps an unstated runner on his base")
  expect(rendered).not.toContain("is stated at the next base")
  expect(rendered).not.toContain("forcedAdvanceOnThirdOut")
})
