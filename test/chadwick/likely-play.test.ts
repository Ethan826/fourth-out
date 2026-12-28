import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PlayButton } from "../../src/domain/likely-results.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { entryText } from "../../src/format/likely-results/entry.ts"
import { digitsOf } from "../../src/format/retrosheet/digits.ts"
import { replay } from "../../src/features/replay.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { observeLikelyPlay } from "../../tools/chadwick/likely-play.ts"
import { applyPlay } from "../../tools/chadwick/play.ts"
import { applyEvent, foldReplay, type Replay } from "../../tools/chadwick/replay.ts"
import { translateLegacy } from "../../tools/chadwick/translate.ts"
import { withRunners } from "./text-fixtures.ts"

const button = PlayButton.enums

const observe = (text: string, changes: Row, bases: ReadonlyArray<number>) => {
  const { replay: started, cursor, before } = withRunners(bases, 0)
  const applied = applyPlay(started, cursor, { ...before, ...changes }, text)
  expect(applied.problem).toEqual(Option.none())
  return observeApplied(applied.replay, text)
}

const observeApplied = (checked: Replay, text: string) => {
  const { before, resolution } = lastApplied(checked)
  return observeLikelyPlay(before, resolution, text)
}

const lastApplied = (checked: Replay) => {
  const { replay: folded, refusal } = foldReplay(checked)
  expect(refusal).toEqual(Option.none())
  assert(folded.folded !== undefined)
  const played = replay(folded.folded)
  assert(Predicate.isTagged(played, ReplayResult.enums.Replayed))
  const last = played.rows.at(-1)
  assert(Predicate.isTagged(last, ReplayOutcome.enums.Applied))
  assert(Option.isSome(last.resolution))
  return { before: last.before, resolution: last.resolution.value.play }
}

const observed = (text: string, changes: Row, bases: ReadonlyArray<number>) => {
  const result = observe(text, changes, bases)
  assert(Result.isSuccess(result))
  return { button: result.success.situation.button,
    fielders: digitsOf(result.success.situation.fielders), text: entryText(result.success.entry) }
}

const single = { EVENT_CD: "20", BAT_DEST_ID: "1" }
const ground = { BATTEDBALL_CD: "G" }
const doublePlay = { ...ground, DP_FL: "T", RUN1_DEST_ID: "0" }
const force = { ...ground, EVENT_CD: "19", BAT_DEST_ID: "1", RUN1_DEST_ID: "0" }
const reachedOnError = { EVENT_CD: "18", BAT_DEST_ID: "1" }
const fielded = [
  { text: "S9/L9.1-3", changes: { ...single, RUN1_DEST_ID: "3" },
    button: button.Single, fielders: "9", entry: "1,3", bases: [1] },
  { text: "S97", changes: single, button: button.Single, fielders: "9", entry: "1", bases: [] },
  { text: "64(1)3/GDP", changes: { ...doublePlay, GDP_FL: "T" },
    button: button.Ground, fielders: "643", entry: "X1,X2/1B", bases: [1] },
  { text: "3(B)3(1)/DP", changes: { ...doublePlay, BATTEDBALL_CD: "P" },
    button: button.Pop, fielders: "3", entry: "X1,X2/B1", bases: [1] },
  { text: "43(B)6(1)/GDP", changes: { ...doublePlay, GDP_FL: "T" },
    button: button.Ground, fielders: "436", entry: "X1,X2/B1", bases: [1] },
  { text: "64(1)/FO", changes: force,
    button: button.FieldersChoice, fielders: "6", entry: "1,X2", bases: [1] },
  { text: "E6", changes: reachedOnError, button: button.Error, fielders: "6", entry: "1", bases: [] },
  { text: "FC6.1X2(64)", changes: force,
    button: button.FieldersChoice, fielders: "6", entry: "1,X2", bases: [1] },
  { text: "36(1)3", changes: doublePlay,
    button: button.Ground, fielders: "363", entry: "X1,X2/1B", bases: [1] },
  { text: "S", changes: single, button: button.Single, fielders: "", entry: "1", bases: [] },
  { text: "14/SH/BG.1-2",
    changes: { ...ground, BUNT_FL: "T", SH_FL: "T", RUN1_DEST_ID: "2" },
    button: button.Bunt, fielders: "14", entry: "X1,2", bases: [1] },
  { text: "3/BP", changes: { BATTEDBALL_CD: "P", BUNT_FL: "T" },
    button: button.Bunt, fielders: "3", entry: "X1", bases: [] },
  { text: "3/BL", changes: { BATTEDBALL_CD: "L", BUNT_FL: "T" },
    button: button.Bunt, fielders: "3", entry: "X1", bases: [] },
  { text: "8/F", changes: { BATTEDBALL_CD: "F" },
    button: button.Fly, fielders: "8", entry: "X1", bases: [] },
  { text: "3/L", changes: { BATTEDBALL_CD: "L" },
    button: button.Line, fielders: "3", entry: "X1", bases: [] },
  { text: "D89", changes: { EVENT_CD: "21", BAT_DEST_ID: "2" },
    button: button.Double, fielders: "8", entry: "2", bases: [] },
  { text: "T98", changes: { EVENT_CD: "22", BAT_DEST_ID: "3" },
    button: button.Triple, fielders: "9", entry: "3", bases: [] },
]

it.each(fielded)("reads button, fielders and entry from $text", (sample) => {
  expect(observed(sample.text, sample.changes, sample.bases))
    .toEqual({ button: sample.button, fielders: sample.fielders, text: sample.entry })
})

it("omits the batter's credited error from the Error button entry for 5E3", () => {
  const text = "5E3/G56-"
  const { replay: started, cursor, before } = withRunners([], 0)
  const applied = applyPlay(started, cursor, { ...before, ...ground,
    EVENT_CD: "2", BAT_DEST_ID: "1", EVENT_OUTS_CT: "0", FLD_CD: "5",
    ERR_CT: "1", ASS1_FLD_CD: "5", ERR1_FLD_CD: "3",
  }, text)
  expect(applied.problem).toEqual(Option.none())
  const resolved = lastApplied(applied.replay)
  const play = resolved.resolution.play
  assert(Predicate.isTagged(play, GameEventKind.enums.BatterPlay))
  expect(play.result).toBe(BatterResult.enums.FieldedOut)
  const stated = play.runners[RunnerOrigin.enums.Batter]
  assert(Option.isSome(stated))
  const { ThirdBase, FirstBase } = FieldingPosition.enums
  expect(stated.value.credits).toEqual([{ handlers: [
    { position: ThirdBase, madeError: false },
    { position: FirstBase, madeError: true },
  ], throwingError: false }])
  const observed = observeLikelyPlay(resolved.before, resolved.resolution, text)
  assert(Result.isSuccess(observed))
  expect(observed.success.situation.button).toBe(button.Error)
  expect(digitsOf(observed.success.situation.fielders)).toBe("53")
  expect(entryText(observed.success.entry)).toBe("1")
})

it("counts an unclassified fielded out as omitted", () => {
  expect(observe("63", {}, [])).toEqual(Result.fail("fieldedOutWithoutBattedBall"))
})

const steal = { EVENT_CD: "4", RUN1_SB_FL: "T", RUN1_DEST_ID: "2" }
const wild = { ...steal, RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1", WP_FL: "T" }

it("counts one steal or two, in part order including a steal of home", () => {
  expect(observed("SB2", steal, [1])).toEqual({
    button: button.Steal, fielders: "", text: "-,2|second",
  })
  expect(observed("SB3;SB2", { ...steal, RUN2_SB_FL: "T", RUN2_DEST_ID: "3" }, [2, 1]))
    .toEqual({ button: button.Steal, fielders: "", text: "-,2,3|second+third" })
  expect(observed("SBH;SB2", { ...steal, RUN3_SB_FL: "T",
    RUN3_DEST_ID: "4", EVENT_RUNS_CT: "1" }, [3, 1]))
    .toEqual({ button: button.Steal, fielders: "", text: "-,2,H|second+homePlate" })
})

it("distinguishes a wild pitch part from a cause on a steal", () => {
  const text = "SB2.3-H(WP)"
  const { replay: started, before } = withRunners([3, 1], 0)
  // The column translator supplies a mixed-part event for this fixture.
  const mixed = translateLegacy({ ...before, ...wild }, text, false).value
  assert(Result.isSuccess(mixed))
  const applied = applyEvent(started, mixed.success)
  assert(Result.isSuccess(applied))
  expect(observeApplied(applied.success, text)).toEqual(Result.fail("unsupportedRunnerParts"))
  expect(observed(text, wild, [3, 1]))
    .toEqual({ button: button.Steal, fielders: "", text: "-,2,H|second" })
  expect(observed("SB2.1-3(WP)", { ...steal, RUN1_DEST_ID: "3", WP_FL: "T" }, [1]))
    .toEqual({ button: button.Steal, fielders: "", text: "-,3|second" })
})

it("marks the credited runner's error on a hit or a pickoff", () => {
  const advance = { ...single, RUN1_DEST_ID: "3" }
  expect(observed("S7.1-3(E7)", advance, [1]).text).toBe("1,3e")
  expect(observed("S7.1-3", advance, [1]).text).toBe("1,3")
  expect(observed("PO1(E1).1-2", { EVENT_CD: "8", RUN1_PK_FL: "T", RUN1_DEST_ID: "2" }, [1]))
    .toEqual({ button: button.Pickoff, fielders: "", text: "-,2e|first" })
})
