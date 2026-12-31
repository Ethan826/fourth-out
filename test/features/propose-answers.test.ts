import { assert, expect, it } from "@effect/vitest"
import { Equal, Option, Predicate } from "effect"
import { DestinationKind } from "../../src/domain/bases.ts"
import { ClickMisfit, ShortCountFix } from "../../src/domain/click-play.ts"
import {
  AtBatLeftUnfinished, CounterExhausted, EntryNotInLedger, NothingToUndo,
  RecordAfterError, RecordAfterSetupRefused,
} from "../../src/domain/decisions.ts"
import { Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { ChoiceNotOffered, ResultChoice, ResultNotLatest } from "../../src/domain/result-menu.ts"
import type { ScorerIntent } from "../../src/domain/scorer-intent.ts"
import { LedgerDoesNotFold } from "../../src/features/decide.ts"
import { SetupMissing } from "../../src/features/fold.ts"
import { proposeAct } from "../../src/features/propose-act.ts"
import {
  PitchAfterPlateAppearanceEnded, RunnersOnOneBase, WalkWithoutFourBalls,
} from "../../src/features/step.ts"
import { historyOf, raw, root } from "../support/batter-moves.ts"
import { B, before, end, replacement } from "../support/decisions.ts"
import { credit, pitch, retractEntry, setupEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import {
  ball, comment, home as crossing, out, play, reached, strike, strikeout, walk,
} from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"
import { p } from "./click-act-fixtures.ts"
import {
  B as Batter, First, H, Second, Third, answersFor, batting, buttons, f, facts,
  kinds, manual, results, retired, safe,
} from "./click-fixtures.ts"
import { continued, umpire } from "./pitch-act-fixtures.ts"
import { answers, clicked, expectProposal, intents, recorded, singleClick, thrown, written } from "./propose-fixtures.ts"
import { correctedTo, hbp, hit, single } from "./result-menu-fixtures.ts"

const k1 = strikeout("d1")
const note = comment("Inserted before the refused play")
const pending = historyOf(strike, strike, strike)
const anotherPitch = thrown(p.Ball)
const pitchKind = PitchActKind.enums
const question = (payload: unknown) => ({ _tag: answers.Question, question: payload })
const refusal = (payload: unknown) => ({ _tag: answers.Refusal, refusal: payload })

const beforeCrossing = historyOf(play(results.Triple, "d1"), play(results.Single, "d2"),
  strikeout("d3"), strikeout("d4"))
const crossingEntry = manual(batting(safe(First), [retired(Second), safe(H)]), [First])
const outFielders = [f.Catcher, f.Shortstop]
const fielding = answersFor({ byOrigin: { [First]: { outFielders } } })
const forceAnswer = answersFor({ byOrigin: { [First]: { outFielders, forceHeld: true } } })
const crossingClick = clicked(buttons.Single, crossingEntry)
const withWalk = [...beforeCrossing, written("6@A", "5@A", "5@A", walk("d5"))]
const changeWalk = (provided: typeof fielding): ScorerIntent => ({
  _tag: intents.ChangeResult, named: ref("6@A"), button: Option.none(),
  entry: crossingEntry, answers: provided,
})

it("asks for the whole umpire count for a typed pitch or an in-play click", () => {
  const offered = umpire(0, 2)
  expect(proposeAct(pending, B, anotherPitch)).toEqual(question({
    _tag: pitchKind.UmpireCount, offered,
  }))
  const strikeThree = written("6@A", "5@A", "5@A", strike, strike, strike)
  expect(proposeAct([...beforeCrossing, strikeThree], B, {
    ...crossingClick, answers: forceAnswer,
  })).toEqual(question({ _tag: kinds.UmpireCount, offered, uncounted: [Third] }))
})

it("returns the original short count and both fixes", () => {
  expect(proposeAct(historyOf(ball), B, clicked(buttons.Walk, batting(safe(First)))))
    .toEqual(question({
      _tag: kinds.ShortCount,
      refusal: new WalkWithoutFourBalls({ event: eventRef("3@B#0"), count: umpire(1, 0) }),
      fixes: [ShortCountFix.enums.MissedPitch, ShortCountFix.enums.UmpireLostCount],
    }))
})

it("keeps the missing fielding facts, uncounted crossing, and force question", () => {
  expect(proposeAct(beforeCrossing, B, crossingClick)).toEqual(question({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [Third],
  }))
  expect(proposeAct(beforeCrossing, B, { ...crossingClick, answers: fielding }))
    .toEqual(question({ _tag: kinds.Force, origin: First }))
})

it("treats failures from kept at plate and change result as whole questions", () => {
  const offered = umpire(0, 2)
  const kept = [...pending, written("5@A", "4@A", "4@A", continued(p.HitBatter, offered), hbp)]
  expect(proposeAct(kept, B, {
    _tag: intents.KeptAtPlate, named: ref("5@A"), outcome: p.Ball, umpireCount: Option.none(),
  })).toEqual(question({ _tag: pitchKind.UmpireCount, offered }))
  expect(proposeAct(withWalk, B, changeWalk(noFielding))).toEqual(question({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [Third],
  }))
})

const noFielding = answersFor({})

it("marks the crossing as uncounted in both the clicked and changed-result replay", () => {
  const runners = {
    [Third]: crossing(1),
    [First]: out(Second, { order: 2, credits: [credit(f.Catcher, f.Shortstop)] }),
  }
  const clickedPlay = expectProposal(beforeCrossing, { ...crossingClick, answers: forceAnswer },
    written("6@B", "5@A", "5@A", play(results.Single, "d5", { runners })))
  const changedPlay = expectProposal(withWalk, changeWalk(forceAnswer),
    correctedTo("7@B", "6@A", "6@A", walk("d5", { runners })))
  for (const [proposal, reference] of [[clickedPlay, "6@B#0"], [changedPlay, "6@A#0 (7@B)"]] as const) {
    assert(Predicate.isTagged(proposal.replay, ReplayResult.enums.Replayed))
    const row = proposal.replay.rows.find(({ event }) => Equal.equals(event, eventRef(reference)))
    assert(row !== undefined && Predicate.isTagged(row, ReplayOutcome.enums.Applied))
    assert(Option.isSome(row.resolution))
    const outcome = row.resolution.value.play.outcomes[Third]
    assert(Option.isSome(outcome))
    expect(outcome.value.destination).toMatchObject({
      _tag: DestinationKind.enums.Home, counted: false,
    })
  }
})

it("preserves the whole misfit and the step refusals with the exact next-entry items", () => {
  expect(proposeAct(historyOf(single), B, singleClick)).toEqual(refusal({
    _tag: kinds.Misfit, reason: ClickMisfit.enums.RunnerPlaces,
  }))
  expect(proposeAct(historyOf(hit), B, anotherPitch)).toEqual(refusal({
    _tag: pitchKind.Refused, refusal: new PitchAfterPlateAppearanceEnded({
      event: eventRef("3@B#0"), pending: PendingResult.enums.PitchHitBatter,
    }),
  }))
  expect(proposeAct(historyOf(single, ball), B,
    clicked(buttons.Single, batting(safe(First), [safe(First)])))).toEqual(refusal({
    _tag: kinds.Refused, refusal: new RunnersOnOneBase({
      event: eventRef("4@B#1"), base: First, origins: [Batter, First],
    }),
  }))
})

it("uses the proposed entry's reference for the pitch and the play trials", () => {
  const hitLedger = historyOf(hit)
  const runnersLedger = historyOf(single, ball)
  const pitchRefusal = proposeAct(hitLedger, B, anotherPitch)
  const playRefusal = proposeAct(runnersLedger, B,
    clicked(buttons.Single, batting(safe(First), [safe(First)])))
  const pitchEntry = expectProposal(hitLedger, recorded(end, hbp),
    written("3@B", "2@A", "2@A", hbp)).entry
  const playEntry = expectProposal(runnersLedger,
    clicked(buttons.Single, batting(safe(First), [safe(Second)])),
    written("4@B", "3@A", "3@A", pitch(p.InPlay), play(results.Single, "d2", {
      runners: { [First]: reached(Second) },
    }))).entry
  expect(pitchRefusal).toMatchObject({
    refusal: { refusal: { event: { entry: pitchEntry.id, version: pitchEntry.id, item: 0 } } },
  })
  expect(playRefusal).toMatchObject({
    refusal: { refusal: { event: { entry: playEntry.id, version: playEntry.id, item: 1 } } },
  })
})

it("preserves result-menu, unfinished at-bat, empty undo, and missing entry refusals", () => {
  const named = ref("2@A")
  expect(proposeAct(historyOf(k1, ball), B, { _tag: intents.AtBatWentOn, named }))
    .toEqual(refusal(new ResultNotLatest({ named })))
  expect(proposeAct(historyOf(k1), B, {
    _tag: intents.KeptAtPlate, named, outcome: p.Ball, umpireCount: Option.none(),
  })).toEqual(refusal(new ChoiceNotOffered({ named, choice: ResultChoice.enums.KeptAtPlate })))
  expect(proposeAct(historyOf(k1), B, {
    _tag: intents.ReplaceAtBatEnd, named, events: replacement(ball).events,
  })).toEqual(refusal(new AtBatLeftUnfinished({ named })))
  expect(proposeAct([root], B, { _tag: intents.Undo }))
    .toEqual(refusal(new NothingToUndo()))
  expect(proposeAct([root], B, { _tag: intents.Retract, named }))
    .toEqual(refusal(new EntryNotInLedger({ named })))
})

const home = Team.enums.HomeTeam
const card = boxFourSetup.lineups[home]
const [first, , ...tail] = card.slots
const badSetup: EncodedGameSetup = {
  ...boxFourSetup, lineups: { ...boxFourSetup.lineups,
    [home]: { ...card, slots: [first, first, ...tail] } },
}
const badRoot = raw(setupEntry("1@A", badSetup))
const brokenPlay = historyOf(strikeout("d9"))
const hidden = written("3@A", "2@A", "2@A", ball)
const max = `${String(Number.MAX_SAFE_INTEGER)}@A`
const exhausted = refusal(new CounterExhausted({ highest: ref(max).counter }))

it.each([anotherPitch, singleClick])("preflights each append and keeps its whole refusal for $_tag", (intent) => {
  expect(proposeAct([], B, intent)).toEqual(refusal(new LedgerDoesNotFold({ refusals: [new SetupMissing()] })))
  expect(proposeAct([root, written(max, "1@A", "1@A", ball)], B, intent)).toEqual(exhausted)
  expect(proposeAct([badRoot], B, intent)).toEqual(refusal(new RecordAfterSetupRefused({
    setup: ref("1@A"), version: ref("1@A"),
  })))
  const earlier = refusal(new RecordAfterError({ refused: eventRef("2@A#0") }))
  expect(proposeAct(brokenPlay, B, intent)).toEqual(earlier)
  expect(proposeAct([...brokenPlay, hidden], B, intent)).toEqual(earlier)
})

it.each([anotherPitch, singleClick])("refuses the last counter before a question or a failed replay for $_tag", (intent) => {
  const terminal = written(max, "3@A", "3@A", strike)
  expect(proposeAct([...historyOf(strike, strike), terminal], B, intent)).toEqual(exhausted)
  const afterRefusal = written(max, "2@A", "2@A", ball)
  expect(proposeAct([...brokenPlay, afterRefusal], B, intent)).toEqual(exhausted)
})

it("allows undo and insert before a refused event in the same broken game", () => {
  expectProposal(brokenPlay, { _tag: intents.Undo },
    raw(retractEntry("3@B", "2@A", "2@A", true)))
  expectProposal(brokenPlay, recorded(before("2@A"), note),
    written("3@B", "2@A", "1@A", note))
  expect(proposeAct(brokenPlay, B, recorded(end, note)))
    .toEqual(refusal(new RecordAfterError({ refused: eventRef("2@A#0") })))
})
