import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { vi } from "vitest"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { ChoiceNotOffered, ResultChoice } from "../../src/domain/result-menu.ts"
import { decideUndo } from "../../src/features/decide.ts"
import * as pitchAct from "../../src/features/pitch-act.ts"
import { currentState } from "../../src/features/replay.ts"
import { atBatWentOn, keptAtPlate, mistypedLastPitch } from "../../src/features/result-pitches.ts"
import { PitchAfterPlateAppearanceEnded } from "../../src/features/step.ts"
import { countedEntries, historyOf, raw, retract, root } from "../support/batter-moves.ts"
import { A, B, replayOf, success } from "../support/decisions.ts"
import { markedStrikeout } from "../support/divergence.ts"
import { pitch, recordEntry, retractEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, between, caughtStealing, comment, observed, play, strike, strikeout, walk, wildPitch } from "../support/plays.ts"
import { eventRef, view } from "../support/step.ts"
import { Second, results } from "./click-fixtures.ts"
import { continued, typedAct, umpire } from "./pitch-act-fixtures.ts"
import { cases, correctedTo, expectWrite, hbp, hit, latest, noPitch, retracted, single, unknown } from "./result-menu-fixtures.ts"

const choice = ResultChoice.enums
const p = PitchOutcome.enums
const pitchKind = PitchActKind.enums
const k1 = strikeout("d1")
const note = comment("retained")

it.each(cases)("retracts the terminal pitch and %s as one act", (result, pitches) => {
  const history = historyOf(...pitches.slice(0, -1))
  const head = `${String(pitches.length)}@A`
  const named = `${String(pitches.length + 1)}@A`
  const last = pitches.at(-1) ?? hit
  const entries = [...history, raw(recordEntry(named, head, head, last, play(result, "d1")))]
  expectWrite(entries, mistypedLastPitch(entries, B, ref(named)),
    retracted(`${String(pitches.length + 2)}@B`, named, named))
})

it("cuts at the final thrown pitch, leaving an earlier ball and trailing comment", () => {
  const entries = [root, raw(recordEntry("2@A", "1@A", "1@A",
    ball, strike, strike, strike, between([wildPitch]), k1, note))]
  expectWrite(entries, mistypedLastPitch(entries, B, ref("2@A")),
    correctedTo("3@B", "2@A", "2@A", ball, strike, strike, note))
})

it.each([
  ["comment only", [hit, hbp, note], [note]],
  ["marker without a throw", [noPitch, k1], [noPitch]],
  ["marker after a throw", [unknown, noPitch, k1], []],
] as const)("cuts the act correctly with %s", (_, events, remaining) => {
  const [event = k1, ...rest] = events
  const entries = [root, raw(recordEntry("2@A", "1@A", "1@A", event, ...rest))]
  const [first, ...kept] = remaining
  expectWrite(entries, mistypedLastPitch(entries, B, ref("2@A")), first === undefined
    ? retracted("3@B", "2@A", "2@A")
    : correctedTo("3@B", "2@A", "2@A", first, ...kept))
})

it("leaves earlier acts and leaves a different half's pitch in the same act", () => {
  const clicked = historyOf(unknown, k1)
  expectWrite(clicked, mistypedLastPitch(clicked, B, ref("3@A")), retracted("4@B", "3@A", "3@A"))
  const earlier = historyOf(single, strikeout("d2"), strikeout("d3"))
  const caught = between([caughtStealing(Second)])
  const entries = [...earlier, raw(recordEntry("5@A", "4@A", "4@A",
    ball, caught, strikeout("bumba001")))]
  expectWrite(entries, mistypedLastPitch(entries, B, ref("5@A")),
    correctedTo("6@B", "5@A", "5@A", ball, caught))
})

it.each([false, true])("names the version in force with retracted older correction %s", (removed) => {
  const original = historyOf(k1)
  const older = [...original, correctedTo("3@A", "2@A", "2@A", k1)]
  const latest = [...older, correctedTo("4@B", "3@A", "3@A", k1, note)]
  const entries = removed ? [...latest, retract(latest, "3@A").entry] : latest
  const head = removed ? "5@A" : "4@B"
  const next = removed ? "6@B" : "5@B"
  expectWrite(entries, mistypedLastPitch(entries, B, ref("3@A")),
    correctedTo(next, head, "4@B", note))

  const noNote = [...older, correctedTo("4@B", "3@A", "3@A", k1)]
  const bare = removed ? [...noNote, retract(noNote, "3@A").entry] : noNote
  const decision = mistypedLastPitch(bare, B, ref("3@A"))
  const retraction = retracted(next, head, "2@A")
  expectWrite(bare, decision, retraction)
  const undone = success(decideUndo([...bare, retraction], B))
  expect(undone).toEqual({
    entry: raw(retractEntry(removed ? "7@B" : "6@B", next, next, true)),
    replay: replayOf(bare),
  })
})

it("reads the entries once and uses the other device's latest correction", () => {
  const original = historyOf(k1)
  const entries = [...original, correctedTo("3@B", "2@A", "2@A", hbp)]
  const unread = countedEntries(entries)
  const once = (function* () { yield* unread })()
  expect(mistypedLastPitch(once, A, ref("2@A")))
    .toEqual(mistypedLastPitch(entries, A, ref("2@A")))
  expect(unread.reads()).toBe(1)
  expect(atBatWentOn(entries, A, ref("2@A"))).toEqual(Result.fail(
    new ChoiceNotOffered({ named: ref("2@A"), choice: choice.AtBatWentOn })))
})

it.each([
  [ball, strike, strike, strike, k1, "1-3", 1, 2],
  [strike, ball, ball, ball, walk("d1"), "4-1", 3, 1],
] as const)("keeps the pitch and asks for the prior legal count", (first, second, third, fourth, result, count, balls, strikes) => {
  const prefix = result.result === results.Walk ? [first, second, third, fourth] : [first, second, third]
  const last = result.result === results.Walk ? ball : strike
  const ledger = historyOf(...prefix.slice(1))
  const head = `${String(prefix.length)}@A`
  const named = `${String(prefix.length + 1)}@A`
  const entries = result.result === results.Walk
    ? [...historyOf(strike, ball, ball), raw(recordEntry(named, head, head, ball, last, result, note))]
    : [...ledger, raw(recordEntry(named, head, head, first, last, result, note))]
  const kept = result.result === results.Walk ? ball : first
  const decision = atBatWentOn(entries, B, ref(named))
  expectWrite(entries, decision, correctedTo(`${String(prefix.length + 2)}@B`, named, named, kept, last, note))
  const state = success(currentState(success(decision).replay))
  expect(view(state).count).toBe(count)
  expect(typedAct(state, p.Ball)).toEqual({ _tag: pitchKind.UmpireCount, offered: umpire(balls, strikes) })
})

it("continues the half after strike three and keeps an added unknown pitch", () => {
  const entries = [...historyOf(strikeout("d1"), strikeout("d2")),
    raw(recordEntry("4@A", "3@A", "3@A", unknown, strikeout("d3")))]
  expectWrite(entries, atBatWentOn(entries, B, ref("4@A")), correctedTo("5@B", "4@A", "4@A", unknown))
  const bare = historyOf(k1)
  expectWrite(bare, atBatWentOn(bare, B, ref("2@A")), retracted("3@B", "2@A", "2@A"))
})

it.each([
  [p.Ball, true, false], [p.CalledStrike, false, true],
] as const)("substitutes %s at 1-0 and keeps the pitch facts", (outcome, catcherBlocked, runnerGoing) => {
  const entries = [root, raw(recordEntry("2@A", "1@A", "1@A",
    ball, { ...hit, catcherBlocked, runnerGoing }, hbp, note))]
  expectWrite(entries, keptAtPlate(entries, B, ref("2@A"), outcome, Option.none()),
    correctedTo("3@B", "2@A", "2@A", ball, { ...pitch(outcome), catcherBlocked, runnerGoing }, note))
})

it.each([[p.Ball, walk("d1")], [p.CalledStrike, k1]] as const)(
  "adds the automatic result when replacing the hit pitch with %s at 3-2", (outcome, result) => {
    const entries = [...historyOf(ball, ball, ball, strike, strike),
      raw(recordEntry("7@A", "6@A", "6@A", hit, hbp))]
    expectWrite(entries, keptAtPlate(entries, B, ref("7@A"), outcome, Option.none()),
      correctedTo("8@B", "7@A", "7@A", pitch(outcome), result))
  },
)

it("adds an unmarked pitch with neither pitch fact for a clicked hit batter", () => {
  const entries = historyOf(ball, hbp)
  expectWrite(entries, keptAtPlate(entries, B, ref("3@A"), p.Ball, Option.none()),
    correctedTo("4@B", "3@A", "3@A", ball))
})

it.each([
  ["no events", []], ["no-pitch marker", [noPitch]], ["observed count", [observed(1, 1)]],
] as const)(
  "removes the result alone with %s before it", (_, prefix) => {
    const entries = historyOf(...prefix, hbp)
    const named = `${String(prefix.length + 2)}@A`
    expectWrite(entries, keptAtPlate(entries, B, ref(named), p.Ball, Option.none()),
      retracted(`${String(prefix.length + 3)}@B`, named, named))
  },
)

it("passes back the count question and records the answer as a mark", () => {
  const count = umpire(1, 2)
  const history = historyOf(ball, strike, strike, strike)
  const entries = [...history, raw(recordEntry("6@A", "5@A", "5@A",
    continued(p.HitBatter, count), hbp))]
  const attempt = (answer: Option.Option<typeof count>) => keptAtPlate(entries, B, ref("6@A"), p.Ball, answer)
  expect(attempt(Option.none())).toEqual(Result.fail({ _tag: pitchKind.UmpireCount, offered: count }))
  expectWrite(entries, attempt(Option.some(count)),
    correctedTo("7@B", "6@A", "6@A", continued(p.Ball, count)))
})

it("returns the recorded result ref when a hit pitch in another act is pending", () => {
  const entries = historyOf(hit, hbp)
  expect(keptAtPlate(entries, B, ref("3@A"), p.Ball, Option.none())).toEqual(Result.fail({
    _tag: pitchKind.Refused, refusal: new PitchAfterPlateAppearanceEnded({
      event: eventRef("3@A#0"), pending: PendingResult.enums.PitchHitBatter,
    }),
  }))
})

it("passes back a pitch-check refusal at the hit pitch's item in the effective correction", () => {
  const original = historyOf(hbp)
  const entries = [...original, correctedTo("3@A", "2@A", "2@A", ball, hit, hbp)]
  const { before: pendingHit } = latest(entries)
  const checkPitch = pitchAct.pitchActFor
  // A bounded count is legal before a real hit pitch. Exercise the refusal
  // handoff by letting the pitch check see a pending hit batter instead.
  using checker = vi.spyOn(pitchAct, "pitchActFor").mockImplementationOnce(
    (_, pitch, count, identity) => checkPitch(pendingHit, pitch, count, identity),
  )
  expect(keptAtPlate(entries, B, ref("2@A"), p.Ball, Option.some(umpire(1, 0))))
    .toEqual(Result.fail({
      _tag: pitchKind.Refused, refusal: new PitchAfterPlateAppearanceEnded({
        event: eventRef("2@A#1 (3@A)"), pending: PendingResult.enums.PitchHitBatter,
      }),
    }))
  expect(checker.mock.calls.map(([, , , identity]) => identity.versions))
    .toEqual([[ref("2@A"), ref("3@A")]])
})

it("refuses kept at the plate on a strikeout", () => {
  const entries = historyOf(ball, markedStrikeout("d1"))
  expect(keptAtPlate(entries, B, ref("3@A"), p.Ball, Option.none())).toEqual(Result.fail(
    new ChoiceNotOffered({ named: ref("3@A"), choice: choice.KeptAtPlate })))
})
