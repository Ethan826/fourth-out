import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import { Team } from "../../src/domain/game.ts"
import { SubstitutionRoleTag } from "../../src/domain/positions.ts"
import {
  CounterExhausted, EntryNotInLedger, LedgerDoesNotFold, RecordAfterError, RecordAfterSetupRefused,
} from "../../src/features/decide.ts"
import { CorrectionOfRetracted, MissingReference, ReplacementKindMismatch, TargetKindMismatch } from "../../src/features/fold.ts"
import { AtBatLeftUnfinished, replaceAtBatEnd } from "../../src/features/replace-at-bat-end.ts"
import { AssertedBatterMismatch } from "../../src/features/step.ts"
import { countedEntries, historyOf, raw, retract, root } from "../support/batter-moves.ts"
import { A, replacement } from "../support/decisions.ts"
import { recordEntry, setupEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, between, balk, comment, observed, override, strikeout, throwTo } from "../support/plays.ts"
import { refusedLineup } from "../support/scorecard-setups.ts"
import { eventRef, playerId } from "../support/step.ts"
import { substitute } from "../support/substitutions.ts"
import { calledForWeather } from "../support/worked/section-13-8.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const entries = historyOf(ball)
const removed = [...entries, retract(entries, "2@A").entry]
const max = `${String(Number.MAX_SAFE_INTEGER)}@A`
const player = "d1"
const result = replacement(strikeout(player)).events

it.each([
  ["retracted entry", removed, "2@A", new CorrectionOfRetracted({ entry: ref("4@A"), target: ref("2@A") })],
  ["missing entry", entries, "70@B", new EntryNotInLedger({ named: ref("70@B") })],
  ["a broken ledger", [root, raw(recordEntry("3@A", "1@A", "2@A", ball))], "3@A",
    new LedgerDoesNotFold({ refusals: [new MissingReference({
      entry: ref("3@A"), role: ReferenceRole.enums.Anchor, missing: ref("2@A"),
    })] })],
  ["counter exhausted", [raw(setupEntry(max, boxFourSetup))], max,
    new CounterExhausted({ highest: ref(max).counter })],
  ["retraction named", removed, "3@A", new TargetKindMismatch({ entry: ref("4@A"), target: ref("3@A") })],
  ["setup named", entries, "1@A", new ReplacementKindMismatch({ entry: ref("3@A"), target: ref("1@A") })],
  ["refused setup", [raw(setupEntry("1@A", refusedLineup(boxFourSetup))),
    raw(recordEntry("2@A", "1@A", "1@A", ball))], "2@A",
    new RecordAfterSetupRefused({ setup: ref("1@A"), version: ref("1@A") })],
  ["after first refusal", historyOf(strikeout("d2"), ball), "3@A",
    new RecordAfterError({ refused: eventRef("2@A#0") })],
  ["refused own event", historyOf(strikeout("d1"), ball), "3@A", new AssertedBatterMismatch({
    event: eventRef("3@A#0 (4@A)"), stated: playerId("d1"), expected: playerId("d2"),
  })],
] as const)("preserves the exact decideCorrect refusal for %s", (_, ledger, named, refusal) => {
  expect(replaceAtBatEnd(ledger, A, ref(named), result)).toEqual(Result.fail(refusal))
})

const kinds = GameEventKind.enums
it.each([
  ball, throwTo(Base.enums.First), observed(0, 0),
  comment("note"), override(Base.enums.First, "bp"), calledForWeather,
  substitute(Team.enums.VisitingTeam, "pinch", { _tag: SubstitutionRoleTag.enums.PinchHitter }, 1),
  { _tag: kinds.PlacedRunner, player }, { _tag: kinds.BattingOrderAdjustment },
] as const)("rejects a lone $_tag without reading the ledger", (event) => {
  const unread = countedEntries(entries)
  const named = ref("2@A")
  expect(replaceAtBatEnd(unread, A, named, replacement(event).events))
    .toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
  expect(unread.reads()).toBe(0)
})

it("reads the ledger before refusing a lone runner play without a third out", () => {
  const unread = countedEntries(entries)
  const named = ref("2@A")
  expect(replaceAtBatEnd(unread, A, named, replacement(between([balk])).events))
    .toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
  expect(unread.reads()).toBe(1)
})
