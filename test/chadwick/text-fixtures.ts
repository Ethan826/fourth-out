import { assert, expect } from "@effect/vitest"
import { Option, Result } from "effect"
import { readGames } from "../../tools/chadwick/input.ts"
import { applyPlay, checkStep } from "../../tools/chadwick/play.ts"
import { setupOf } from "../../tools/chadwick/records.ts"
import { beginReplay } from "../../tools/chadwick/replay.ts"
import { row, setupText } from "./fixtures.ts"

/** Builds the initial state by replaying hits from the highest base down. */
export const withRunners = (bases: ReadonlyArray<number>, outs: number) => {
  const game = readGames(setupText())[0]
  assert(game !== undefined)
  const setup = setupOf(game)
  assert(Result.isSuccess(setup))
  const started = beginReplay(game.id, setup.success)
  assert(Result.isSuccess(started))
  let progress = checkStep(started.success, { sequence: "" })
  let batter = 1
  const occupied: Record<string, string> = {}
  for (const base of bases) {
    const input = row({ ...occupied, BAT_ID: "v" + String(batter),
      EVENT_CD: String(19 + base), BAT_DEST_ID: String(base),
      PITCH_SEQ_TX: "X" })
    progress = applyPlay(progress.replay, progress.cursor, input,
      "SDT"[base - 1] ?? "")
    expect(progress.problem).toEqual(Option.none())
    occupied["BASE" + String(base) + "_RUN_ID"] = "v" + String(batter)
    occupied["RUN" + String(base) + "_DEST_ID"] = String(base)
    batter++
  }
  for (let index = 0; index < outs; index++) {
    progress = applyPlay(progress.replay, progress.cursor, row({ ...occupied,
      BAT_ID: "v" + String(batter), OUTS_CT: String(index),
      PITCH_SEQ_TX: "X" }), "8")
    expect(progress.problem).toEqual(Option.none())
    batter++
  }
  const before = row({ ...occupied, BAT_ID: "v" + String(batter),
    OUTS_CT: String(outs) })
  return { replay: progress.replay, cursor: progress.cursor, before }
}
