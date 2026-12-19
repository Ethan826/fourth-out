import { Array as Arr, Predicate, Record as Rec, Result, String as Str } from "effect"
import { ExportResultKind, type ExportHeader } from "../../src/domain/export.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { projectForExport } from "../../src/features/export.ts"
import { encodeEventFile } from "../../src/format/retrosheet/index.ts"
import { occurrencesAt } from "./export-compare.ts"
import { headerOf } from "./export-input.ts"
import { pairPlays } from "./export-pair.ts"
import { sourceKey, type ExportCheck, type PreparedGame } from "./export-types.ts"
import { matchedPlay, matchingIndex, readGames, type GameRecords, type Row } from "./input.ts"
import { count, type Counts } from "./problem.ts"
import type { OriginalPlay, Replay } from "./replay.ts"
import type { GameResult } from "./result.ts"

const tagOf = ({ _tag }: { readonly _tag: string }) => _tag

/** A result without paired differences, including a refusal's details. */
export const unpaired = (
  game: string, kind: string, detail: unknown, leftOut: Counts = Rec.empty(),
): ExportCheck => ({
  game, kind, detail, leftOut, occurrences: Arr.empty(),
})

/** Count every omission, including omissions in complete projections. */
export const omissionCounts = (
  game: Game, projected: PreparedGame["export"],
): Counts => {
  const counts: Counts = Rec.empty()
  const events = new Map(game.events.map(({ ref, event }) => [sourceKey(ref), event]))
  for (const omitted of projected.projection.leftOut) {
    const event = events.get(sourceKey(omitted.event))
    count(counts, "reason:" + omitted.reason)
    count(counts, "event:" + (event === undefined ? "sourceNotFound" : tagOf(event)))
  }
  return counts
}

/** Project and encode through the core, retaining the full refusal location. */
export const prepareGame = (
  game: Game, header: ExportHeader,
  originals: ReadonlyMap<string, OriginalPlay> = new Map(),
  originalLines: ReadonlyArray<string> = Arr.empty(),
): Result.Result<PreparedGame, ExportCheck> => {
  const projected = projectForExport(game, header)
  if (Result.isFailure(projected)) return Result.fail(unpaired(
    header.id, "projectionRefused:" + tagOf(projected.failure), projected.failure))
  const text = encodeEventFile(projected.success.projection.records)
  if (Result.isFailure(text)) return Result.fail(unpaired(
    header.id, "encodeRefused:" + tagOf(text.failure), text.failure,
    omissionCounts(game, projected.success)))
  return Result.succeed({
    id: header.id, game, export: projected.success, text: text.success,
    originals, originalLines,
  })
}

/** Only checker agreements reach the header, fold and projection. */
export const prepareOriginal = (
  records: GameRecords, checked: GameResult, replay: Replay | undefined,
  originalLines: ReadonlyArray<string>,
): Result.Result<PreparedGame, ExportCheck> => {
  if (checked.kind !== "agrees" && checked.kind !== "agreesWithInferredOrder") {
    return Result.fail(unpaired(records.id, checked.kind, {
      eventId: checked.eventId, lineNumber: checked.lineNumber,
      originalLine: originalLines[checked.lineNumber - 1], row: checked.stated,
    }))
  }
  const header = headerOf(records)
  if (Result.isFailure(header)) return Result.fail(unpaired(
    records.id, "headerNotRead", String(header.failure)))
  if (replay === undefined) return Result.fail(unpaired(
    records.id, "projectionRefused:ReplayMissing", checked))
  const folded = replay.folded
  if (folded === undefined) return Result.fail(unpaired(
    records.id, "projectionRefused:FoldMissing", checked))
  const originals = new Map(folded.events.flatMap(({ ref }): Array<
    readonly [string, OriginalPlay]
  > => {
    const play = replay.originals.get(ref.item)
    return play === undefined ? Arr.empty() : [[sourceKey(ref), play]]
  }))
  return prepareGame(folded, header.success, originals, originalLines)
}

/** Compare all rows and choose the first unallowed occurrence (ruling 7). */
export const checkExport = (
  prepared: PreparedGame, rows: ReadonlyArray<Row>, offset = 0,
): ExportCheck => {
  const leftOut = omissionCounts(prepared.game, prepared.export)
  const pairing = pairPlays(prepared, rows, offset)
  if (Result.isFailure(pairing)) {
    const { kind, recordIndex } = pairing.failure
    const detail = kind === "rowsDoNotMatch" ? pairingDetail(prepared, rows, offset) :
      { kind, recordIndex }
    return unpaired(prepared.id, kind, detail, leftOut)
  }
  const paired = pairing.success
  const incomplete = Predicate.isTagged(prepared.export,
    ExportResultKind.enums.Incomplete)
  const occurrences = paired.plays.flatMap((play, index) => {
    const last = index === paired.plays.length - 1
    return occurrencesAt(play, last && !incomplete ? paired.final : undefined,
      last && incomplete)
  })
  const first = occurrences.find(({ allowed }) => allowed === undefined)
  if (first !== undefined) {
    const kind = first.kind.startsWith("replay:") ? "differsFromReplay:" :
      "differsFromOriginal:"
    return { game: prepared.id, kind: kind + first.comparison.field,
      detail: first, occurrences, leftOut }
  }
  const kind = incomplete ? incompleteKind(prepared, rows) : "agrees"
  const last = paired.plays.at(-1)
  const detail = last === undefined ? prepared.export.projection.leftOut[0] :
    { evidence: last.evidence, original: last.original, exported: last.row }
  return { game: prepared.id, kind, detail,
    occurrences, leftOut }
}

/** Locate the first unmatched exported row or line, when present. */
const pairingDetail = (
  prepared: PreparedGame, rows: ReadonlyArray<Row>, offset: number,
) => {
  const file = readGames(prepared.text)[0]
  if (file === undefined) return { expected: prepared.id, rows: rows.length }
  const plays = file.records.filter(matchedPlay)
  const index = matchingIndex(file, rows) ?? 0
  const line = plays[index]
  const record = line === undefined ? undefined :
    prepared.export.projection.records[line.lineNumber - 1]
  const source = record?.sources.at(-1)
  const original = source === undefined ? undefined :
    prepared.originals.get(sourceKey(source))
  return {
    game: prepared.id, expectedRows: plays.length, actualRows: rows.length,
    exportedEventId: rows[index]?.EVENT_ID, expectedEventId: index + 1,
    exportedLineNumber: line === undefined ? undefined : offset + line.lineNumber,
    exportedLine: line === undefined ? undefined :
      prepared.text.split("\n")[line.lineNumber - 1],
    originalEventId: original?.row.EVENT_ID, originalLineNumber: original?.record.lineNumber,
    originalLine: original === undefined ? undefined :
      prepared.originalLines[original.record.lineNumber - 1],
    sources: record?.sources, stated: rows[index],
  }
}

const incompleteKind = (prepared: PreparedGame, rows: ReadonlyArray<Row>) =>
  rows.length === 0 ? "incompleteNothingWritten" :
    "agreesIncomplete:" + (prepared.export.projection.leftOut[0]?.reason ??
      Str.empty)
