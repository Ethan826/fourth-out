import { expect, it } from "@effect/vitest"
import { Array as Arr, Option } from "effect"
import { RecordAfterError } from "../../src/domain/decisions.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { proposeAct } from "../../src/features/propose-act.ts"
import { historyOf, root } from "../support/batter-moves.ts"
import { B } from "../support/decisions.ts"
import { pitch } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { play, strike, strikeout } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { p } from "./click-act-fixtures.ts"
import {
  First, balls, batting, buttons, f, kinds, results, retired,
} from "./click-fixtures.ts"
import { continued, umpire } from "./pitch-act-fixtures.ts"
import {
  answers, clicked, expectProposal, intents, singleClick, thrown, written,
} from "./propose-fixtures.ts"
import { correctedTo, hbp, single } from "./result-menu-fixtures.ts"

const pending = historyOf(strike, strike, strike)
const offered = umpire(0, 2)
const supplied = umpire(1, 1)

it("records the typed ball with the supplied umpire count", () => {
  expectProposal(pending, {
    _tag: intents.Pitch,
    pitch: pitch(p.Ball),
    umpireCount: Option.some(supplied),
  }, written("5@B", "4@A", "4@A", continued(p.Ball, supplied)))
})

it("records the clicked single after an X with the supplied count", () => {
  expectProposal(pending, {
    ...singleClick,
    answers: { ...singleClick.answers, umpireCount: Option.some(supplied) },
  }, written("5@B", "4@A", "4@A", continued(p.InPlay, supplied), single))
})

it("records the supplied count when the batter stayed at the plate", () => {
  const hit = continued(p.HitBatter, offered)
  const entries = [...pending, written("5@A", "4@A", "4@A", hit, hbp)]
  expectProposal(entries, {
    _tag: intents.KeptAtPlate, named: ref("5@A"), outcome: p.Ball,
    umpireCount: Option.some(supplied),
  }, correctedTo("6@B", "5@A", "5@A", continued(p.Ball, supplied)))
})

it("records the shortstop and first baseman on a clicked ground out", () => {
  const ground = clicked(buttons.Ground, batting(retired(First)))
  expectProposal([root], {
    ...ground,
    click: { button: buttons.Ground, fielders: [f.Shortstop, f.FirstBase] },
  }, written("2@B", "1@A", "1@A", play(results.FieldedOut, "d1", {
    battedBall: { type: balls.Ground }, fielders: [f.Shortstop, f.FirstBase],
  })))
})

it.each([
  {
    intent: thrown(p.Ball),
    question: { _tag: PitchActKind.enums.UmpireCount, offered },
  },
  {
    intent: singleClick,
    question: { _tag: kinds.UmpireCount, offered, uncounted: Arr.empty() },
  },
])("returns the earlier refusal before asking for a count for $intent._tag", ({
  intent, question,
}) => {
  const broken = [...pending, written("5@A", "4@A", "4@A", strikeout("d9"))]
  expect(proposeAct(pending, B, intent)).toEqual({
    _tag: answers.Question, question,
  })
  expect(proposeAct(broken, B, intent)).toEqual({
    _tag: answers.Refusal,
    refusal: new RecordAfterError({ refused: eventRef("5@A#0") }),
  })
})
