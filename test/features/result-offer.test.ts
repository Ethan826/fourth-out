import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { decideUndo } from "../../src/features/decide.ts"
import { latestResult } from "../../src/features/recorded-result.ts"
import { asksOnPitch, choicesOn, onPitchOffer } from "../../src/features/result-menu.ts"
import { runnerButtonsAfter } from "../../src/features/runner-buttons-after.ts"
import { ResultChoice } from "../../src/domain/result-menu.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { historyOf, raw } from "../support/batter-moves.ts"
import { A, success } from "../support/decisions.ts"
import { recordEntry } from "../support/encoded.ts"
import { ball, comment, out, play, reached, strikeout, stolenBase, walk, wildPitch } from "../support/plays.ts"
import { typed } from "../support/step.ts"
import { B, First, Second, Third, buttons, kinds, manual, marks, results, retired, running, safe } from "./click-fixtures.ts"
import { row } from "./click-menu-fixtures.ts"
import { alongside } from "./on-pitch-fixtures.ts"
import { correctedTo, hbp, inspected, latest, single } from "./result-menu-fixtures.ts"

const k1 = strikeout("d1")
const k2 = strikeout("d2")
const steal = stolenBase(Second)
const onSecond = running([safe(Second)], [Second])
const runnersOnFirst = [row(buttons.Steal, [First], [onSecond])]
const expectedChoice = (result: ReturnType<typeof latest>, entry: typeof onSecond,
  event: typeof k1) => Option.some({
  choices: [{ entry, act: { _tag: kinds.Ready, play: { ...result.play, event: typed(event) }, uncounted: [] } }],
})

it("offers a list for a steal, a wild pitch with no runners, and a hand-set start without a row", () => {
  const result = latest(historyOf(single, k2))
  expect(onPitchOffer(runnersOnFirst, result, buttons.Steal)).toEqual(
    expectedChoice(result, alongside(retired(First), [safe(Second)], [Second]),
      strikeout("d2", { alongside: [steal] })))
  expect(onPitchOffer([], result, buttons.Steal)).toEqual(Option.some({
    entry: manual(alongside(retired(First), [safe(First)]), [B]),
  }))
  const empty = latest(historyOf(k1))
  expect(onPitchOffer([], empty, buttons.WildPitch)).toEqual(
    expectedChoice(empty, alongside(safe(First), []), strikeout("d1", {
      alongside: [wildPitch], runners: { [B]: reached(First) },
    })))
})

it("offers the recorded safe batter in the list after a dropped strike", () => {
  const result = latest(historyOf(single, k2, strikeout("d3"), strikeout("d4", {
    runners: { [B]: reached(First), [First]: reached(Third) },
  })))
  expect(onPitchOffer([row(buttons.Steal, [First], [onSecond], 2)], result, buttons.Steal)).toEqual(
    expectedChoice(result, alongside(safe(First), [safe(Second)], [Second]),
      strikeout("d4", { alongside: [steal], runners: { [B]: reached(First) } })))
})

it("uses the before-state eligibility, excluding a no-op third-out steal", () => {
  const walked = latest(historyOf(walk("d1")))
  expect(onPitchOffer(runnersOnFirst, walked, buttons.Steal)).toEqual(Option.none())
  const status = runnerButtonsAfter(runnersOnFirst, walked.before, walked.play.event, walked.after, walked.play)
    .find(({ button }) => button === buttons.Steal)
  expect(status).toEqual({ button: buttons.Steal, onPitch: false, nextAtBat: true, refusal: Option.none() })
  expect(onPitchOffer([], latest(historyOf(hbp)), buttons.WildPitch)).toEqual(Option.none())
  const thirdOut = latest(historyOf(single, k2, strikeout("d3"), strikeout("d4")))
  const table = [row(buttons.Steal, [First], [onSecond], 2)]
  expect(onPitchOffer(table, thirdOut, buttons.Steal)).toEqual(Option.none())
})

it("keeps the offer after a comment and ends it after a pitch", () => {
  const entries = historyOf(single, k2)
  const offer = (later: EncodedGameEvent) => {
    const added = raw(recordEntry("4@B", "3@A", "3@A", later))
    const { game, played } = inspected([...entries, added])
    return Option.flatMap(latestResult(game, played), (result) =>
      onPitchOffer(runnersOnFirst, result, buttons.Steal))
  }
  expect(offer(comment("after"))).toEqual(
    expectedChoice(latest(entries), alongside(retired(First), [safe(Second)], [Second]),
      strikeout("d2", { alongside: [steal] })))
  expect(offer(ball)).toEqual(Option.none())
})

it.each([
  [k1, true],
  [strikeout("d1", { marks: [marks.Throw] }), true],
  [walk("d1"), true],
  [play(results.IntentionalWalk, "d1"), true],
  [hbp, false],
] as const)("determines the question and ordered choices for $result", (playResult, asked) => {
  const result = latest(historyOf(playResult))
  expect(asksOnPitch(result)).toBe(asked)
  const c = ResultChoice.enums
  expect(choicesOn(result)).toEqual(asked
    ? [c.MistypedLastPitch, c.AtBatWentOn, c.ChangeResult]
    : [c.MistypedLastPitch, c.KeptAtPlate])
})

it.each([marks.DoublePlay, marks.GroundedIntoDoublePlay, marks.LinedIntoDoublePlay, marks.TriplePlay])(
  "ends the question when the play has the %s out mark", (mark) => {
    const entries = historyOf(single, play(results.Single, "d2", { runners: { [First]: reached(Second) } }),
      strikeout("d3", { marks: [mark], runners: { [First]: out(Second), [Second]: out(Third) } }))
    expect(asksOnPitch(latest(entries))).toBe(false)
  },
)

it("ends the question on a force mark or an alongside steal and reopens it after undo", () => {
  const force = walk("d2", { marks: [marks.ForceOut], runners: { [First]: out(Second) } })
  expect(asksOnPitch(latest(historyOf(single, force)))).toBe(false)
  const entries = historyOf(single, k2)
  const correction = correctedTo("4@A", "3@A", "3@A", strikeout("d2", { alongside: [steal] }))
  const joined = [...entries, correction]
  expect(asksOnPitch(latest(joined))).toBe(false)
  expect(asksOnPitch(latest([...joined, success(decideUndo(joined, A)).entry]))).toBe(true)
})

it.each([
  ["an alongside steal", strikeout("d2", { alongside: [steal] })],
  ["an out mark", walk("d2", { marks: [marks.ForceOut], runners: { [First]: out(Second) } })],
] as const)("closes the offer despite a ready button when the result has %s", (_, ending) => {
  const result = latest(historyOf(single, ending))
  const { before, after, play } = result
  const button = buttons.WildPitch
  expect(runnerButtonsAfter([], before, play.event, after, play))
    .toContainEqual(expect.objectContaining({ button, onPitch: true }))
  expect(onPitchOffer([], result, button)).toEqual(Option.none())
})
