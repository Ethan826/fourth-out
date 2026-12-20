import { expect, it } from "@effect/vitest"
import { Arbitrary, Array as Arr, Equal, Option, Predicate, Result, Schema } from "effect"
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
import { decisionGame, decisionGameReference, exportGames } from "../support/export-games.ts"
import { commandFrom, commands, runCommand } from "../support/generated-decisions.ts"
import { modelGame } from "../support/decision-model.ts"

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
  const byCounter = Arr.groupBy(all, (ref) => String(ref.entry.counter))
  for (const { ref } of game.events) {
    const candidates = byCounter[String(ref.entry.counter)] ?? Arr.empty()
    expect(candidates.filter((actual) => Equal.equals(actual, ref))).toEqual([ref])
  }
}

const checkCompleteness = (game: Game, result: ExportResult, rows: ReturnType<typeof appliedRows>) => {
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

const coverage = (game: Game, result: ExportResult, rows: ReturnType<typeof appliedRows>) => {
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
    const rows = appliedRows(game)
    checkPartition(game, result)
    checkCompleteness(game, result, rows)
    for (const kind of coverage(game, result, rows)) seen.add(kind)
  }
  expect(seen).toEqual(new Set([
    "known", "unseen", "between pitches", "change", "call", "extra half",
    "placement choice", "complete", "incomplete",
  ]))
}

// Each run checks the full coverage set. Twelve separate tests leave room
// for load even when the first run initializes the scorer.
for (let run = 1; run <= 12; run += 1) {
  it.prop(`P16 partitions every effective event and classifies completeness (${String(run)} of 12)`,
    [seed, commands], partitionsAndClassifies, { arbitrary: { runs: 1 } })
}

it("generates the reference ledger through accepted edits and a refusal", () => {
  const script = [
    32, // A writes two comments at the end.
    1048644, // A replaces that record with two other comments.
    70, // A removes the original record.
    7, // A takes back the removal.
    0, // A writes before a missing entry, which is refused.
  ]
  const accepted = new Set<string>()
  const checkDraw = (draw: number, index: number) => {
    const before = decisionGameReference(script.slice(0, index))
    const command = commandFrom(draw, success(modelGame(before.entries)))
    const attempt = runCommand(before.entries, command)
    const prefix = script.slice(0, index + 1)
    const reference = decisionGameReference(prefix)
    expect(decisionGame(prefix)).toEqual(reference)
    if (reference.entries.length > before.entries.length) {
      expect(Result.isSuccess(attempt)).toBe(true)
      accepted.add(command.kind)
    }
    return attempt
  }
  const attempts = Arr.map(script, checkDraw)
  expect(accepted).toEqual(new Set(["write", "replace", "remove", "takeBack"]))
  expect(Arr.some(attempts, Result.isFailure)).toBe(true)
  const strikeoutsAndEdits = [
    0x1c020, // A writes a strikeout and a comment.
    0x1c020, // A writes the second strikeout and a comment.
    0x1c020, // A writes the third strikeout, ending the half, and a comment.
    0x1c068, // B writes the next side's first strikeout and a comment.
    0x200070, // A writes two comments at the end.
    0x400004, // A attempts a setup replacement at a missing entry.
    15, // B takes back its strikeout record.
  ]
  expect(decisionGame(strikeoutsAndEdits)).toEqual(decisionGameReference(strikeoutsAndEdits))
})
