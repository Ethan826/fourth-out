import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { EntryKind, ReferenceRole } from "../../src/domain/ledger.ts"
import { decideCorrect, decideRecord, LedgerDoesNotFold, type Decided } from "../../src/features/decide.ts"
import { checkLedger, foldLedger, MissingReference } from "../../src/features/fold.ts"
import { movedBy, movedByWith } from "../../src/features/moved-by.ts"
import { replay } from "../../src/features/replay.ts"
import { correct, historyOf, move, raw, record, retract, root } from "../support/batter-moves.ts"
import { A, before, replacement, success } from "../support/decisions.ts"
import { correctEntry, recordEntry, retractEntry, setupEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment, strike, strikeout } from "../support/plays.ts"
import { refusedLineup } from "../support/scorecard-setups.ts"
import { setupOf } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"

const missing = Result.fail(new LedgerDoesNotFold({ refusals: [
  new MissingReference({ entry: ref("3@A"), role: ReferenceRole.enums.Parent, missing: ref("2@A") }),
  new MissingReference({ entry: ref("3@A"), role: ReferenceRole.enums.Anchor, missing: ref("2@A") }),
] }))

it("requires both ledgers to fold and returns their complete diagnostics", () => {
  const bridge = record([root], ball)
  const next = record([root, bridge.entry], strike)
  expect(Result.isSuccess(foldLedger([root, next.entry, bridge.entry]))).toBe(true)
  expect(movedBy([root, next.entry], bridge)).toEqual(missing)
  expect(movedBy([root], next)).toEqual(missing)
})

const measured = (entries: ReadonlyArray<GameEntry>, decision: Decided) => {
  let folds = 0
  let replays = 0
  const run = movedByWith((prefix) => {
    folds += 1
    return checkLedger(prefix)
  }, (game) => {
    replays += 1
    return replay(game)
  })
  const result = run(entries, decision)
  return { result, folds, replays }
}

it("folds twice and replays once for an ordinary append", () => {
  const entries = historyOf(ball)
  expect(measured(entries, record(entries, strike))).toEqual({
    result: Result.succeed([]), folds: 2, replays: 1,
  })
})

it("checks only the preceding prefix when it knows the pitch's last batter", () => {
  const initial = historyOf(strikeout("d1"), ball)
  const hidden = retract(initial, "3@A").entry
  const after = [...initial, hidden]
  expect(measured(after, retract(after, "4@A"))).toEqual({
    result: Result.succeed([]), folds: 3, replays: 2,
  })
})

it("stops after the prefix that introduced an unknown corrected version", () => {
  const edited = [raw(setupEntry("1@A", refusedLineup(boxFourSetup))),
    raw(recordEntry("2@A", "1@A", "1@A", comment("tail"))),
    raw(recordEntry("3@A", "2@A", "2@A", ball)),
    raw(correctEntry("4@A", "3@A", "3@A", strike)),
    raw(retractEntry("5@A", "4@A", "2@A"))]
  const repaired = success(decideCorrect(edited, A, root.id, {
    _tag: EntryKind.enums.Setup, setup: setupOf(boxFourSetup),
  }))
  expect(measured(edited, repaired)).toEqual({
    result: Result.succeed([]), folds: 3, replays: 2,
  })
})

it("skips 300 appends after removing an early pitch in a 352-entry ledger", () => {
  const first = record([root], strikeout("d1"), ball).entry
  const initial = [root, first, record([root, first], strike).entry,
    ...Array.from({ length: 48 }, (_, index) => {
      const counter = index + 4
      const parent = `${String(counter - 1)}@A`
      return raw(recordEntry(`${String(counter)}@A`, parent, parent, comment("before")))
    })]
  const hide = retract(initial, "2@A").entry
  const appends = Array.from({ length: 300 }, (_, index) => {
    const counter = index + 53
    const parent = `${String(counter - 1)}@A`
    return raw(recordEntry(`${String(counter)}@A`, parent, index === 0 ? "51@A" : parent,
      comment("tail")))
  })
  const entries = [...initial, hide, ...appends]
  const restore = retract(entries, "52@A")
  expect(measured(entries, restore)).toEqual({
    result: Result.succeed([move("3@A#0", "d1", "d2")]), folds: 3, replays: 2,
  })
})

it("keeps the only prefix that knew a batter immediately before an insert", () => {
  const initial = historyOf(strikeout("d1"), ball)
  const insert = success(decideRecord(initial, A, {
    place: before("2@A"), ...replacement(strikeout("d1")),
  }))
  const entries = [...initial, insert.entry]
  expect(measured(entries, correct(entries, "2@A", strikeout("d2")))).toEqual({
    result: Result.succeed([move("3@A#0", "d2", "d3")]), folds: 3, replays: 2,
  })
})
