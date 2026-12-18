import { expect, it } from "@effect/vitest"
import { Arbitrary, Equal, Option, Predicate, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { ExportResultKind, type ExportResult } from "../../src/domain/export.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { ReachedOnTag, type GameState } from "../../src/domain/state.ts"
import { projectForExport } from "../../src/features/export.ts"
import { replay } from "../../src/features/replay.ts"
import { success } from "../support/decisions.ts"
import { header } from "../support/export.ts"
import { exportGames } from "../support/export-games.ts"
import { commands } from "../support/generated-decisions.ts"

const kinds = GameEventKind.enums
const seed = Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 0, maximum: 1000,
})))

const appliedRows = (game: Game) => {
  const played = replay(game)
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return expect.unreachable("setup refused")
  }
  return played.rows.map((row) => Predicate.isTagged(row, ReplayOutcome.enums.Applied)
    ? row : expect.unreachable("generated ledger refused"))
}

/** Canonical reference-free state for the independent completeness assertion. */
const stateFields = (state: GameState) => ({
  ...state,
  plateAppearance: { ...state.plateAppearance, firstEvent: Option.none() },
  bases: Object.fromEntries(Object.entries(state.bases).map(([base, runner]) =>
    [base, Option.map(runner, (each) => ({
      ...each, reachedOn: Predicate.isTagged(each.reachedOn, ReachedOnTag.enums.ReachedOnPlay)
        ? { _tag: ReachedOnTag.enums.ReachedOnPlay } : each.reachedOn,
    }))])),
})

const checkPartition = (game: Game, result: ExportResult) => {
  const written = result.projection.records.flatMap(({ sources }) => sources)
  const omitted = result.projection.leftOut.map(({ event }) => event)
  const all = [...written, ...omitted]
  expect(all).toHaveLength(game.events.length)
  for (const { ref } of game.events) {
    expect(all.filter((actual) => Equal.equals(actual, ref))).toEqual([ref])
  }
}

const checkCompleteness = (game: Game, result: ExportResult) => {
  const rows = appliedRows(game)
  const changed = result.projection.leftOut.some(({ event }) => {
    const input = game.events.find(({ ref }) => Equal.equals(ref, event))
    const row = rows.find((row) => Equal.equals(row.event, event))
    if (!input || !row) return expect.unreachable("unknown omitted event")
    if (Predicate.isTagged(input.event, kinds.GameCalled)) return false
    return !Equal.equals(stateFields(row.before), stateFields(row.after))
  })
  expect(result).toMatchObject({ _tag: changed
    ? ExportResultKind.enums.Incomplete : ExportResultKind.enums.Complete })
}

const coverage = (game: Game, result: ExportResult) => {
  const rows = appliedRows(game)
  const seen = new Set<string>()
  game.events.forEach(({ event }, index) => {
    const row = rows[index]
    if (!row) return expect.unreachable("missing generated row")
    if (Predicate.isTagged(event, kinds.BatterPlay) &&
      event.result === BatterResult.enums.IntentionalWalkSignaled) {
      seen.add(Option.isSome(row.before.plateAppearance.count) ? "known" : "unseen")
    }
    if (Predicate.isTagged(event, kinds.Comment) &&
      game.events[index - 1]?.event &&
      game.events[index + 1]?.event &&
      Predicate.isTagged(game.events[index - 1]?.event, kinds.Pitch) &&
      Predicate.isTagged(game.events[index + 1]?.event, kinds.Pitch)) {
      seen.add("between pitches")
    }
    if (Predicate.isTagged(event, kinds.Substitution)) seen.add("change")
    if (Predicate.isTagged(event, kinds.GameCalled)) seen.add("call")
    if (Predicate.isTagged(event, kinds.PlacedRunner)) seen.add("placement choice")
    if (row.after.inning > 9 && Option.exists(row.after.bases[Base.enums.Second],
      ({ reachedOn }) => Predicate.isTagged(reachedOn, ReachedOnTag.enums.PlacedOnBase))) {
      seen.add("extra half")
    }
  })
  seen.add(Predicate.isTagged(result, ExportResultKind.enums.Complete)
    ? "complete" : "incomplete")
  return seen
}

/** Every generated game partitions its events and classifies completeness. */
const partitionsAndClassifies = (
  [number, script]: readonly [number, ReadonlyArray<number>],
) => {
  const seen = new Set<string>()
  for (const game of exportGames(number, script)) {
    const result = success(projectForExport(game, header))
    checkPartition(game, result)
    checkCompleteness(game, result)
    for (const kind of coverage(game, result)) seen.add(kind)
  }
  expect(seen).toEqual(new Set([
    "known", "unseen", "between pitches", "change", "call", "extra half",
    "placement choice", "complete", "incomplete",
  ]))
}

// Twelve runs in three tests of four, so each stays inside the default
// timeout under a full parallel run (T09c landing, 2026-12-18).
const fourRuns = { arbitrary: { runs: 4 } }

it.prop("P16 partitions every effective event and classifies completeness (1 of 3)",
  [seed, commands], partitionsAndClassifies, fourRuns)

it.prop("P16 partitions every effective event and classifies completeness (2 of 3)",
  [seed, commands], partitionsAndClassifies, fourRuns)

it.prop("P16 partitions every effective event and classifies completeness (3 of 3)",
  [seed, commands], partitionsAndClassifies, fourRuns)
