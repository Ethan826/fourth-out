import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { ChoiceNotOffered, ResultChoice, ResultNotLatest } from "../../src/domain/result-menu.ts"
import { changeResult, joinOnPitch } from "../../src/features/change-result.ts"
import { CounterExhausted, LedgerDoesNotFold } from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { onPitchChoices, startingEntry } from "../../src/features/on-pitch-choices.ts"
import { onPitchOffer, plainResult } from "../../src/features/result-menu.ts"
import { atBatWentOn, keptAtPlate, mistypedLastPitch } from "../../src/features/result-pitches.ts"
import { TooManyOuts } from "../../src/features/step.ts"
import { historyOf, raw, root } from "../support/batter-moves.ts"
import { A, B, replayOf, success } from "../support/decisions.ts"
import { markedStrikeout } from "../support/divergence.ts"
import { credit, recordEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment, home, out, play, reached, strike, strikeout, stolenBase, walk, wildPitch } from "../support/plays.ts"
import { eventRef, typed } from "../support/step.ts"
import {
  B as Batter, First, H, Second, Third, answersFor, batting, buttons, errorCredit, f,
  facts, kinds, manual, marks, results, retired, running, safe,
} from "./click-fixtures.ts"
import { row } from "./click-menu-fixtures.ts"
import { alongside } from "./on-pitch-fixtures.ts"
import { correctedTo, expectWrite, hbp, hit, latest, single } from "./result-menu-fixtures.ts"

const choice = ResultChoice.enums
const k1 = strikeout("d1")
const k2 = strikeout("d2")
const steal = stolenBase(Second)
const stealEntry = alongside(retired(First), [safe(Second)], [Second])
const caught = alongside(retired(First), [retired(Second)], [Second])
const table = [row(buttons.Steal, [First], [running([safe(Second)], [Second])])]
const noAnswers = answersFor({})
const note = comment("preserved")
const fielders = [f.Catcher, f.FirstBase]
const bareBatter = batting(retired(First))

it.each([false, true])("corrects strike three with a steal, preserving the ball and comment, join %s", (join) => {
  const prefix = historyOf(single, strike, strike)
  const entries = [...prefix, raw(recordEntry("5@A", "4@A", "4@A", ball, strike, k2, note))]
  const result = join
    ? joinOnPitch(entries, B, ref("5@A"), buttons.Steal, stealEntry, noAnswers)
    : changeResult(entries, B, ref("5@A"), Option.some(buttons.Steal), stealEntry, noAnswers)
  expect(success(result).uncounted).toEqual([])
  expectWrite(entries, Result.map(result, ({ decided }) => decided),
    correctedTo("6@B", "5@A", "5@A", ball, strike, strikeout("d2", { alongside: [steal] }), note))
})

it("records a dropped third strike by hand with no runner button", () => {
  const entries = historyOf(k1)
  const set = manual(batting(safe(First, true)))
  const answer = answersFor({ byOrigin: { [Batter]: { errorFielders: [f.Catcher] } } })
  const result = changeResult(entries, B, ref("2@A"), Option.none(), set, answer)
  expectWrite(entries, Result.map(result, ({ decided }) => decided),
    correctedTo("3@B", "2@A", "2@A", strikeout("d1", {
      runners: { [Batter]: { ...reached(First), credits: [errorCredit(f.Catcher)] } },
    })))
})

it("passes through misfits, missing fielders and refusals with the current recorded reference", () => {
  const original = historyOf(single, k2, strikeout("d3"), strikeout("d4"))
  const entries = [...original, correctedTo("6@B", "5@A", "5@A", strikeout("d4"))]
  const attempt = (entry: typeof caught) => changeResult(entries, A, ref("5@A"),
    Option.some(buttons.CaughtStealing), entry, noAnswers)
  expect(attempt(running([retired(Second)], [Second]))).toEqual(Result.fail({
    _tag: kinds.Misfit, reason: ClickMisfit.enums.BatterPlace,
  }))
  expect(attempt(caught)).toEqual(Result.fail({
    _tag: kinds.Refused, refusal: new TooManyOuts({ event: eventRef("5@A#0 (6@B)"), outs: 4 }),
  }))
  expect(changeResult(historyOf(single, k2), B, ref("3@A"), Option.some(buttons.CaughtStealing),
    caught, noAnswers)).toEqual(Result.fail({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [],
  }))
})

it("passes through the force question and reports a crossing that does not count", () => {
  const entries = historyOf(play(results.Triple, "d1"), play(results.Single, "d2"),
    strikeout("d3"), strikeout("d4"), walk("d5"))
  const set = manual(batting(safe(First), [retired(Second), safe(H)]), [First])
  const outFielders = [f.Catcher, f.Shortstop]
  const attempt = (answers: ReturnType<typeof answersFor>) =>
    changeResult(entries, B, ref("6@A"), Option.none(), set, answers)
  expect(attempt(answersFor({ byOrigin: { [First]: { outFielders } } })))
    .toEqual(Result.fail({ _tag: kinds.Force, origin: First }))
  const expected = correctedTo("7@B", "6@A", "6@A", walk("d5", { runners: {
    [Third]: home(1), [First]: out(Second, { order: 2, credits: [credit(f.Catcher, f.Shortstop)] }),
  } }))
  expect(attempt(answersFor({ byOrigin: { [First]: { outFielders, forceHeld: true } } })))
    .toEqual(Result.succeed({ decided: { entry: expected, replay: replayOf([...entries, expected]) }, uncounted: [Third] }))
})

it.each([
  ["corrected bare result", strikeout("d2", { fielders, runners: { [Batter]: out(First) } }), true],
  ["first version with a steal", strikeout("d2", { fielders, alongside: [steal] }), false],
  ["first version with out and other marks", strikeout("d2", {
    fielders, marks: [marks.DoublePlay, marks.Throw], runners: { [First]: out(Second) },
  }), false],
] as const)("uses the same plain start for %s", (_, original, corrected) => {
  const history = historyOf(single, corrected ? k2 : original)
  const entries = corrected ? [...history, correctedTo("4@A", "3@A", "3@A", original)] : history
  const current = latest(entries)
  const plain = strikeout("d2", { marks: original.marks.includes(marks.Throw) ? [marks.Throw] : [] })
  const joined = { ...plain, alongside: [steal] }
  expect(plainResult(current)).toEqual(typed(plain))
  expect(onPitchChoices(table, current.before, plainResult(current), buttons.Steal, current.play))
    .toEqual([{ entry: stealEntry, act: { _tag: kinds.Ready, play: { ...current.play, event: typed(joined) }, uncounted: [] } }])
  const hand = startingEntry(table, current.before, plainResult(current), Option.some(buttons.Steal), current.play)
  expect(hand).toEqual(manual(stealEntry, [Batter]))
  expectWrite(entries, Result.map(changeResult(entries, B, ref("3@A"), Option.some(buttons.Steal), hand, noAnswers),
    ({ decided }) => decided), corrected ? correctedTo("5@B", "4@A", "4@A", joined)
    : correctedTo("4@B", "3@A", "3@A", joined))
})

it("starts over on a second change, keeping the missed-count mark", () => {
  const entries = historyOf(single, strike, markedStrikeout("d2"))
  const first = success(changeResult(entries, B, ref("4@A"), Option.some(buttons.Steal), stealEntry, noAnswers))
  const once = [...entries, first.decided.entry]
  const wp = alongside(retired(First), [safe(Second)])
  const second = changeResult(once, A, ref("4@A"), Option.some(buttons.WildPitch), wp, noAnswers)
  expectWrite(once, Result.map(second, ({ decided }) => decided),
    correctedTo("6@A", "5@B", "5@B", { ...markedStrikeout("d2"),
      alongside: [wildPitch], runners: { [First]: reached(Second) },
    }))
})

it("keeps K23 and a first-version dropped third strike as recorded", () => {
  const k23 = strikeout("d1", { fielders })
  const entries = historyOf(k23)
  expectWrite(entries, Result.map(changeResult(entries, B, ref("2@A"), Option.none(), bareBatter, noAnswers),
    ({ decided }) => decided), correctedTo("3@B", "2@A", "2@A", k23))
  const dropped = strikeout("d2", { runners: { [Batter]: reached(First) } })
  const prior = play(results.Double, "d1")
  const droppedEntries = historyOf(prior, dropped)
  const start = manual(alongside(safe(First), [safe(Third)], [Third]))
  const expected = correctedTo("4@B", "3@A", "3@A", { ...dropped, alongside: [stolenBase(Third)] })
  for (const result of [
    joinOnPitch(droppedEntries, B, ref("3@A"), buttons.Steal, start, noAnswers),
    changeResult(droppedEntries, B, ref("3@A"), Option.some(buttons.Steal), start, noAnswers),
  ]) {
    expectWrite(droppedEntries, Result.map(result, ({ decided }) => decided), expected)
  }
})

it("joins a steal after a hand-set dropped third strike, keeping its safe batter", () => {
  const entries = historyOf(play(results.Double, "d1"), k2)
  const hand = manual(batting(safe(First), [safe(Second)]))
  const first = changeResult(entries, A, ref("3@A"), Option.none(), hand, noAnswers)
  const dropped = strikeout("d2", { runners: { [Batter]: reached(First) } })
  expectWrite(entries, Result.map(first, ({ decided }) => decided),
    correctedTo("4@A", "3@A", "3@A", dropped))
  const once = [...entries, success(first).decided.entry]
  const joined = joinOnPitch(once, B, ref("3@A"), buttons.Steal,
    manual(alongside(safe(First), [safe(Third)], [Third])), noAnswers)
  expectWrite(once, Result.map(joined, ({ decided }) => decided),
    correctedTo("5@B", "4@A", "4@A", { ...dropped, alongside: [stolenBase(Third)] }))
})

it("joins from corrected K23 fielders and changes the same result from a plain strikeout", () => {
  const original = historyOf(single, k2)
  const withFielders = strikeout("d2", { fielders })
  const entries = [...original, correctedTo("4@A", "3@A", "3@A", withFielders)]
  const named = ref("3@A")
  const changed = changeResult(entries, B, named, Option.some(buttons.Steal), stealEntry, noAnswers)
  const joined = joinOnPitch(entries, B, named, buttons.Steal, stealEntry, noAnswers)
  expectWrite(entries, Result.map(changed, ({ decided }) => decided),
    correctedTo("5@B", "4@A", "4@A", strikeout("d2", { alongside: [steal] })))
  expectWrite(entries, Result.map(joined, ({ decided }) => decided),
    correctedTo("5@B", "4@A", "4@A", { ...withFielders, alongside: [steal] }))
})

it("joins when a button has no offer and returns a step refusal when illegal", () => {
  const entries = historyOf(single, k2, strikeout("d3"), strikeout("d4"))
  const result = latest(entries)
  const noOffer = [
    row(buttons.Steal, [First], [running([safe(Second)], [Second])], 2),
    row(buttons.CaughtStealing, [First], [running([retired(Second)], [Second])], 2),
  ]
  expect(onPitchOffer(noOffer, result, buttons.Steal)).toEqual(Option.none())
  expect(onPitchOffer(noOffer, result, buttons.CaughtStealing)).toEqual(Option.none())
  const joined = strikeout("d4", { alongside: [steal] })
  const ready = joinOnPitch(entries, B, ref("5@A"), buttons.Steal, stealEntry, noAnswers)
  expectWrite(entries, Result.map(ready, ({ decided }) => decided), correctedTo("6@B", "5@A", "5@A", joined))
  expect(joinOnPitch(entries, B, ref("5@A"), buttons.CaughtStealing, caught, noAnswers)).toEqual(Result.fail({
    _tag: kinds.Refused, refusal: new TooManyOuts({ event: eventRef("5@A#0"), outs: 4 }),
  }))
  const withSteal = historyOf(single, strikeout("d2", { alongside: [steal] }))
  expect(joinOnPitch(withSteal, B, ref("3@A"), buttons.Steal, stealEntry, noAnswers)).toEqual(
    Result.fail(new ChoiceNotOffered({ named: ref("3@A"), choice: choice.JoinOnPitch })))
})

it("orders fold, counter, latest-result and choice refusals before a click question", () => {
  const max = `${String(Number.MAX_SAFE_INTEGER)}@B`
  const entries = historyOf(single, k2)
  const exhausted = raw(recordEntry(max, "3@A", "3@A", note))
  const attempt = (ledger: typeof entries, named: string) =>
    changeResult(ledger, A, ref(named), Option.some(buttons.CaughtStealing), manual(caught), noAnswers)
  const broken = [root, exhausted] as const
  const diagnostic = foldLedger(broken)
  expect(attempt(broken, "99@B")).toEqual(Result.mapError(diagnostic,
    (refusals) => new LedgerDoesNotFold({ refusals })))
  for (const named of ["3@A", "99@B"]) {
    expect(attempt([...entries, exhausted], named)).toEqual(
      Result.fail(new CounterExhausted({ highest: ref(max).counter })))
  }
  expect(attempt(historyOf(hbp, ball), "2@A")).toEqual(Result.fail(new ResultNotLatest({ named: ref("2@A") })))
  expect(attempt(historyOf(hbp), "2@A")).toEqual(
    Result.fail(new ChoiceNotOffered({ named: ref("2@A"), choice: choice.ChangeResult })))
})

it("closes every applicable action on a later pitch and keeps it open after a comment", () => {
  const named = ref("3@A")
  for (const later of [ball, note]) {
    const entries = historyOf(single, k2, later)
    const hitEntries = [...historyOf(ball), raw(recordEntry("3@A", "2@A", "2@A", hit, hbp)),
      raw(recordEntry("4@A", "3@A", "3@A", later))]
    const attempts: ReadonlyArray<Result.Result<unknown, unknown>> = [
      mistypedLastPitch(entries, B, named), atBatWentOn(entries, B, named),
      changeResult(entries, B, named, Option.some(buttons.Steal), stealEntry, noAnswers),
      joinOnPitch(entries, B, named, buttons.Steal, stealEntry, noAnswers),
      keptAtPlate(hitEntries, B, named, PitchOutcome.enums.Ball, Option.none()),
    ]
    for (const attempt of attempts) {
      if (later === ball) expect(attempt).toEqual(Result.fail(new ResultNotLatest({ named })))
      else expect(Result.isFailure(attempt)).toBe(false)
    }
  }
})
