import { expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition, SubstitutionRoleTag } from "../../src/domain/positions.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { decideCorrect, decideRecord } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { A, before, replacement, success } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import { correct, historyOf, kinds, move, raw, record, retract, root } from "../support/batter-moves.ts"
import { ball, between, comment, observed, play, stolenBase, strike, strikeout, throwTo } from "../support/plays.ts"
import { refusedLineup } from "../support/scorecard-setups.ts"
import { eventRef, setupOf } from "../support/step.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import { boxFourSetup, dueForStrikeouts } from "../support/worked/setup.ts"
import { setupEntry } from "../support/encoded.ts"

const visiting = Team.enums.VisitingTeam
const order = boxFourSetup.lineups[visiting]
const [first, second, ...remaining] = order.slots
const swapped: typeof boxFourSetup = {
  ...boxFourSetup,
  lineups: { ...boxFourSetup.lineups, [visiting]: { ...order, slots: [second, first, ...remaining] } },
}
const setupVersion = (setup: typeof boxFourSetup) => ({
  _tag: EntryKind.enums.Setup, setup: setupOf(setup),
})
const insert = (entries: ReturnType<typeof historyOf>, at: string, event: EncodedGameEvent) =>
  success(decideRecord(entries, A, { place: before(at), ...replacement(event) }))

it("keeps an applied throw before refusal and excludes the refused pitch and its suffix", () => {
  const signal = play(BatterResult.enums.IntentionalWalkSignaled, "d1")
  const prefix = historyOf(signal)
  const result = record(prefix, strike, strike, strike, strikeout("d2")).entry
  const started = [...prefix, result]
  const entries = [...started, record(started, throwTo(Base.enums.First), ball, strike).entry]
  const cut = correct(entries, "3@A", strike, strike, strike)
  expect(cut.replay).toMatchObject({ rows: [
    ...Array.from({ length: 5 }, () => ({ _tag: ReplayOutcome.enums.Applied })),
    { _tag: ReplayOutcome.enums.Refused, event: eventRef("4@A#1") },
    { _tag: ReplayOutcome.enums.AfterError, event: eventRef("4@A#2") },
  ] })
  expect(movedBy(entries, cut)).toEqual(Result.succeed([
    move("4@A#0", "d3", "d2", kinds.PickoffThrow),
  ]))
})

it("finds batters through two refused setup prefixes without inventing any", () => {
  const pitch = record([root], ball).entry
  const entries = [raw(setupEntry("1@A", refusedLineup(boxFourSetup))), pitch]
  const repaired = success(decideCorrect(entries, A, root.id, setupVersion(boxFourSetup)))
  expect(movedBy(entries, repaired)).toEqual(Result.succeed([]))
  const valid = [...entries, repaired.entry]
  const broken = retract(valid, "3@A")
  expect(Predicate.isTagged(broken.replay, ReplayResult.enums.SetupRefused)).toBe(true)
  expect(movedBy(valid, broken)).toEqual(Result.succeed([]))
  const invalid = [...valid, broken.entry]
  const changed = success(decideCorrect(invalid, A, root.id, setupVersion(swapped)))
  expect(movedBy(invalid, changed)).toEqual(Result.succeed([move("2@A#0", "d1", "d2")]))
})

it("reports every tracked kind and excludes applied notes and substitutions", () => {
  const prefix = historyOf(play(BatterResult.enums.IntentionalWalkSignaled, "d1"), strikeout("d2"))
  const later = record(prefix, ball, throwTo(Base.enums.First),
    between([stolenBase(Base.enums.Second)]), observed(1, 0), comment("note"),
    substitute(Team.enums.HomeTeam, "relief", fielder(FieldingPosition.enums.Pitcher)))
  const entries = [...prefix, later.entry]
  const decision = retract(entries, "3@A")
  for (const [played, batter] of [[later.replay, "d3"], [decision.replay, "d2"]] as const) {
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
      return expect.unreachable("expected a replay with an accepted setup")
    }
    expect(played.rows.slice(-2)).toMatchObject([4, 5].map((item) => ({
      _tag: ReplayOutcome.enums.Applied,
      event: eventRef(`4@A#${String(item)}`),
      before: { plateAppearance: { batter } },
    })))
  }
  expect(movedBy(entries, decision)).toEqual(Result.succeed([
    move("4@A#0", "d3", "d2"), move("4@A#1", "d3", "d2", kinds.PickoffThrow),
    move("4@A#2", "d3", "d2", kinds.RunnerPlay),
    move("4@A#3", "d3", "d2", kinds.ObservedCount),
  ]))
})

it("moves pitches after an inserted result, a pinch hitter or a corrected order", () => {
  const entries = historyOf(ball)
  const pinch = substitute(visiting, "pinch", { _tag: SubstitutionRoleTag.enums.PinchHitter }, 1)
  expect(movedBy(entries, insert(entries, "2@A", strikeout("d1"))))
    .toEqual(Result.succeed([move("2@A#0", "d1", "d2")]))
  expect(movedBy(entries, insert(entries, "2@A", pinch)))
    .toEqual(Result.succeed([move("2@A#0", "d1", "pinch")]))
  const decision = success(decideCorrect(entries, A, ref("1@A"), setupVersion(swapped)))
  expect(movedBy(entries, decision)).toEqual(Result.succeed([move("2@A#0", "d1", "d2")]))
})

it("keeps game order after a later write inserts an earlier pitch", () => {
  const initial = historyOf(strikeout("d1"), strike)
  const entries = [...initial, insert(initial, "3@A", ball).entry]
  expect(movedBy(entries, retract(entries, "2@A"))).toEqual(Result.succeed([
    move("4@A#0", "d2", "d1"), move("3@A#0", "d2", "d1"),
  ]))
})

it("keeps a pitch with the same player after both lineups cycle", () => {
  const initial = historyOf(ball)
  const decision = success(decideRecord(initial, A, {
    place: before("2@A"),
    ...replacement(strikeout("d1"), ...dueForStrikeouts(18).slice(1).map((id) => strikeout(id))),
  }))
  expect(movedBy(initial, decision)).toEqual(Result.succeed([]))
})
