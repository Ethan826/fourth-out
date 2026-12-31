import { expect, it } from "@effect/vitest"
import { Arbitrary, Array as Arr, Option, Predicate, Schema } from "effect"
import type { ScorerIntent } from "../../src/domain/scorer-intent.ts"
import { proposeAct } from "../../src/features/propose-act.ts"
import { historyOf, move, raw, root } from "../support/batter-moves.ts"
import { afterEntry, B, before, end, replacement, replayOf } from "../support/decisions.ts"
import { pitch, retractEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment, play, strike, strikeout, stolenBase } from "../support/plays.ts"
import { buttons, f, First, results, retired, safe, Second } from "./click-fixtures.ts"
import { alongside } from "./on-pitch-fixtures.ts"
import { answers, expectProposal, intents, noAnswers, proposed, recorded, singleClick, thrown, written } from "./propose-fixtures.ts"
import { p } from "./click-act-fixtures.ts"
import { continued, umpire } from "./pitch-act-fixtures.ts"
import { correctedTo, hbp, hit, single } from "./result-menu-fixtures.ts"

const k1 = strikeout("d1")
const k2 = strikeout("d2")
const note = comment("Scorer's note")
const fielders = [f.Catcher, f.FirstBase]
const k23 = strikeout("d2", { fielders })
const withSteal = { alongside: [stolenBase(Second)] }
const stealEntry = alongside(retired(First), [safe(Second)], [Second])
const menuHistory = [...historyOf(single, k2), correctedTo("4@A", "3@A", "3@A", k23)]
const changed: ScorerIntent = {
  _tag: intents.ChangeResult, named: ref("3@A"), button: Option.some(buttons.Steal),
  entry: stealEntry, answers: noAnswers,
}
const changedEntry = correctedTo("5@B", "4@A", "4@A", { ...k2, ...withSteal })

it("records the typed third strike before its automatic strikeout in one entry", () => {
  expectProposal(historyOf(strike, strike), thrown(p.CalledStrike),
    written("4@B", "3@A", "3@A", strike, k1))
})

it("records the added in-play pitch before the clicked hit in one entry", () => {
  expectProposal(historyOf(ball), singleClick,
    written("3@B", "2@A", "2@A", pitch(p.InPlay), single))
})

it("removes the mistyped pitch and its result while retaining the earlier pitches", () => {
  const entries = [root, written("2@A", "1@A", "1@A", strike, strike, strike, k1)]
  expectProposal(entries, { _tag: intents.MistypedLastPitch, named: ref("2@A") },
    correctedTo("3@B", "2@A", "2@A", strike, strike))
})

it("keeps the pitch when the at-bat went on", () => {
  const entries = [root, written("2@A", "1@A", "1@A", strike, strike, strike, k1)]
  expectProposal(entries, { _tag: intents.AtBatWentOn, named: ref("2@A") },
    correctedTo("3@B", "2@A", "2@A", strike, strike, strike))
})

it("replaces the hit pitch when the batter stayed at the plate", () => {
  const entries = [root, written("2@A", "1@A", "1@A", hit, hbp, note)]
  expectProposal(entries, {
    _tag: intents.KeptAtPlate, named: ref("2@A"), outcome: p.Ball,
    umpireCount: Option.none(),
  }, correctedTo("3@B", "2@A", "2@A", ball, note))
})

it("changes the result from its plain form and joins a runner play to the recorded form", () => {
  expectProposal(menuHistory, changed, changedEntry)
  expectProposal(menuHistory, {
    _tag: intents.JoinOnPitch, named: ref("3@A"), button: buttons.Steal,
    entry: stealEntry, answers: noAnswers,
  }, correctedTo("5@B", "4@A", "4@A", { ...k23, ...withSteal }))
})

it("records before and after the named entry using its neighboring anchors", () => {
  const entries = historyOf(ball, strike)
  expectProposal(entries, recorded(before("2@A"), note),
    written("4@B", "3@A", "1@A", note))
  expectProposal(entries, recorded(afterEntry("2@A"), note),
    written("4@B", "3@A", "2@A", note))
})

it("corrects a named act to its complete replacement", () => {
  const entries = historyOf(ball, note)
  expectProposal(entries, {
    _tag: intents.Correct, named: ref("2@A"), replacement: replacement(strike),
  }, correctedTo("4@B", "3@A", "2@A", strike))
})

it("replaces an older at-bat with a complete new ending", () => {
  const entries = historyOf(k1, k2)
  const double = play(results.Double, "d1")
  expectProposal(entries, {
    _tag: intents.ReplaceAtBatEnd, named: ref("2@A"), events: replacement(double).events,
  }, correctedTo("4@B", "3@A", "2@A", double))
})

it("retracts the named act and undoes the newest act with different causes", () => {
  const entries = historyOf(comment("Older note"), note)
  expectProposal(entries, { _tag: intents.Retract, named: ref("2@A") },
    raw(retractEntry("4@B", "3@A", "2@A")))
  expectProposal(entries, { _tag: intents.Undo },
    raw(retractEntry("4@B", "3@A", "3@A", true)))
})

it("lists both reassigned pitches after retraction and no moves after taking back a note", () => {
  const result = written("2@A", "1@A", "1@A", strike, strike, strike, k1)
  const pitches = written("3@A", "2@A", "2@A", ball, strike)
  const entries = [root, result, pitches, written("4@A", "3@A", "3@A", note)]
  expectProposal(entries, { _tag: intents.Retract, named: ref("2@A") },
    raw(retractEntry("5@B", "4@A", "2@A")), [
      move("3@A#0", "d2", "d1"), move("3@A#1", "d2", "d1"),
    ])
  expectProposal(entries, { _tag: intents.Retract, named: ref("4@A") },
    raw(retractEntry("5@B", "4@A", "4@A")))
})

it("recovers the batter of both pitches hidden by an earlier refusal", () => {
  const result = written("2@A", "1@A", "1@A", strike, strike, strike, k1)
  const earlier = written("3@A", "2@A", "2@A", ball)
  const hidden = written("4@A", "3@A", "3@A", ball, strike)
  const cut = correctedTo("5@A", "4@A", "2@A", strike, strike, strike)
  const marked = continued(p.Ball, umpire(0, 2))
  const entries = [root, result, earlier, hidden, cut]
  expectProposal(entries, {
    _tag: intents.Correct, named: ref("3@A"), replacement: replacement(marked),
  }, correctedTo("6@B", "5@A", "3@A", marked), [
    move("4@A#0", "d2", "d1"), move("4@A#1", "d2", "d1"),
  ])
})

it("reads a single-use ledger once and leaves its entries unchanged", () => {
  const input = [...historyOf(single, k2), correctedTo("4@A", "3@A", "3@A", k23)]
  const frozen = Object.freeze(input)
  let reads = 0
  const once = {
    [Symbol.iterator]: () => {
      expect(reads).toBe(0)
      reads += 1
      return frozen[Symbol.iterator]()
    },
  }
  expect(proposeAct(once, B, changed)).toEqual(proposeAct(menuHistory, B, changed))
  expect(reads).toBe(1)
  expect(input).toEqual(menuHistory)
})

const draws = Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 1, maximum: 6,
})))
const generatedIntents = (text: string): ReadonlyArray<ScorerIntent> => [
  thrown(p.Ball), singleClick, recorded(end, comment(text)), { _tag: intents.Undo },
  { _tag: intents.Retract, named: ref(text) },
]

it.prop("repeats generated proposals exactly and agrees with a fresh fold and replay",
  [draws, draws], ([length, selection]) => {
    const entries = historyOf(...Arr.makeBy(length, (index) =>
      comment(`Note ${String(index + selection)}`)))
    const actions = generatedIntents(`${String(90 + selection)}@A`)
    const proposalCount = actions.filter((intent) => {
      const actual = proposeAct(entries, B, intent)
      expect(actual).toEqual(proposeAct(entries, B, intent))
      if (!Predicate.isTagged(actual, answers.Proposal)) return false
      expect(proposed(actual).replay).toEqual(replayOf([...entries, actual.entry]))
      return true
    }).length
    expect(proposalCount * 2).toBeGreaterThanOrEqual(actions.length)
  }, { arbitrary: { runs: 5 } },
)
