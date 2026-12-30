import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { RetractionCause } from "../../src/domain/ledger.ts"
import { ResultChoice } from "../../src/domain/result-menu.ts"
import { decideRetract, decideUndo } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { replaceAtBatEnd } from "../../src/features/replace-at-bat-end.ts"
import { modelGame } from "../support/decision-model.ts"
import { chooser } from "../support/choices.ts"
import { A, B, replacement, success } from "../support/decisions.ts"
import { historyOf, move, raw, root } from "../support/batter-moves.ts"
import { recordEntry, retractEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment, play, strike, strikeout } from "../support/plays.ts"
import { typed } from "../support/step.ts"
import { drawnChoice } from "./generated-menu-actions.ts"
import { correct, matchesLatest, proposal, rememberedMoves, remove, resultKind, type Ledger } from "./generated-result-model.ts"
import { cases, correctedTo, hbp, hit } from "./result-menu-fixtures.ts"

const c = ResultChoice.enums
const allChoices = [c.MistypedLastPitch, c.AtBatWentOn, c.ChangeResult, c.JoinOnPitch] as const
const note = comment("other device")
const resultChoiceCases = cases.flatMap(([result, pitches]) => {
  const choices = result === resultKind.HitByPitch ? [c.MistypedLastPitch, c.KeptAtPlate] : allChoices
  return choices.map((choice) => ({ result, pitches, choice }))
})

it.each(resultChoiceCases)("fixed draws cover $choice on $result on both devices", ({ result, pitches, choice }) => {
  const draw = chooser(18511)
  const verified = new Map<string, number>()
  for (const [scorer, other] of [[A, B], [B, A]] as const) {
    const [first, ...rest] = pitches
    const resultId = `3@${other}`
    const entries: Ledger = [root,
      raw(recordEntry(`2@${scorer}`, "1@A", "1@A", comment(String(draw(500))))),
      raw(recordEntry(resultId, `2@${scorer}`, `2@${scorer}`, first, ...rest, play(result, "d1"), note)),
    ]
    const model = success(modelGame(entries))
    const latest = matchesLatest(model)
    expect(latest?.preceding).toHaveLength(pitches.length)
    const trial = drawnChoice(model, scorer, ref(resultId), choice)
    expect(trial.covered).toBe(`${result}/${choice}`)
    expect(trial.attempt).toEqual(trial.expected)
    if (Result.isSuccess(trial.expected)) {
      const { entry } = trial.expected.success
      verified.set(entry.id.device, (verified.get(entry.id.device) ?? 0) + 1)
    }
  }
  expect(verified.get(A)).toBeGreaterThanOrEqual(1)
  expect(verified.get(B)).toBeGreaterThanOrEqual(1)
})

it.each([
  ["pitch refused", historyOf(hit, hbp), c.KeptAtPlate, "3@A"],
  ["choice unavailable", historyOf(hbp), c.ChangeResult, "2@A"],
  ["older or missing", historyOf(strikeout("d1"), ball), c.AtBatWentOn, "2@A"],
] as const)("fixed draws pin the %s menu rejection", (covered, entries, choice, named) => {
  const trial = drawnChoice(success(modelGame(entries)), B, ref(named), choice)
  expect(trial.covered).toBe(covered)
  expect(Result.isFailure(trial.expected)).toBe(true)
  expect(trial.attempt).toEqual(trial.expected)
})

const rememberPrefixes = (entries: Ledger) => {
  const remember = rememberedMoves()
  for (let length = 1; length < entries.length; length += 1) {
    const before = success(modelGame([entries[0], ...entries.slice(1, length)]))
    const after = success(modelGame([entries[0], ...entries.slice(1, length + 1)]))
    remember(before, after)
  }
  return remember
}

it.each([true, false])("pins an older-prefix move when restoring a hidden pitch, undo %s", (undo) => {
  const initial = historyOf(comment("before the pitch"))
  const entries: Ledger = [...initial, raw(recordEntry("3@B", "2@A", "2@A", ball)),
    raw(retractEntry("4@B", "3@B", "3@B")),
    raw(recordEntry("5@A", "4@B", "2@A", strikeout("d1"))),
    raw(retractEntry("6@B", "5@A", "4@B")),
    raw(retractEntry("7@A", "6@B", "6@B", true)),
    raw(retractEntry("8@A", "7@A", "5@A", true))]
  const before = success(modelGame(entries))
  const target = ref("4@B")
  const removal = remove(before, B, target, undo ? RetractionCause.enums.Undo : RetractionCause.enums.Scorer)
  const decision = undo ? decideUndo(entries, B) : decideRetract(entries, B, target)
  expect(decision).toEqual(proposal(entries, removal))
  const after = success(modelGame([...entries, removal]))
  const knownEarlier = rememberPrefixes(entries)(before, after)
  expect(knownEarlier).toEqual({ older: 1, moves: [move("3@B#0", "d2", "d1")] })
  expect(movedBy(entries, success(decision))).toEqual(Result.succeed(knownEarlier.moves))
})

it("pins an older-prefix move when replacing an at-bat unblocks replay", () => {
  const original = historyOf(strikeout("d1"), strikeout("d2"), strike)
  const entries: Ledger = [...original, correctedTo("5@B", "4@A", "2@A", note)]
  const before = success(modelGame(entries))
  const named = ref("3@A")
  const ending = strikeout("d1")
  const correction = correct(before, A, named, typed(ending))
  const decision = replaceAtBatEnd(entries, A, named, replacement(ending).events)
  expect(decision).toEqual(proposal(entries, correction))
  const after = success(modelGame([...entries, correction]))
  const knownEarlier = rememberPrefixes(entries)(before, after)
  expect(knownEarlier).toEqual({ older: 1, moves: [move("4@A#0", "d3", "d2")] })
  expect(movedBy(entries, success(decision))).toEqual(Result.succeed(knownEarlier.moves))
})
