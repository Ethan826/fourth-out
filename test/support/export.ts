import { assert, expect } from "@effect/vitest"
import { Predicate, Result, Schema } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import {
  ExportHeader, ExportRecordKind, ExportResultKind,
  type ExportResult,
} from "../../src/domain/export.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { projectForExport } from "../../src/features/export.ts"
import { encodeEventFile } from "../../src/format/retrosheet/index.ts"
import { appended } from "./encoded.ts"
import { decoded } from "./issues.ts"
import { gameOf } from "./step-rows.ts"
import { setupOneA } from "./worked/setup.ts"

/** Header shared by the worked export fixtures. */
export const header = decoded(Schema.decodeUnknownResult(ExportHeader)({
  id: "BAL198206270", date: { year: 1982, month: 6, day: 27 }, number: 0,
}))

/** Append one act per event to a contiguous worked ledger. */
export const extend = (
  ledger: ReadonlyArray<EncodedGameEntry>, ...events: ReadonlyArray<EncodedGameEvent>
) => [...ledger, ...appended(`${String(ledger.length)}@A`, ledger.length + 1,
  events)]

/** A ledger starting from the worked setup. */
export const ledgerOf = (...events: ReadonlyArray<EncodedGameEvent>) =>
  extend([setupOneA], ...events)

/** Project successfully and verify the writer accepts each fixture. */
export const projected = (ledger: ReadonlyArray<EncodedGameEntry>) => {
  const game = gameOf(ledger)
  const result = projectForExport(game, header)
  if (Result.isFailure(result)) return assert.fail(JSON.stringify(result))
  const projection = result.success.projection
  const written = encodeEventFile(projection.records)
  if (Result.isFailure(written)) return assert.fail(JSON.stringify(written))
  const refs = projection.records.flatMap((each) => each.sources)
    .concat(projection.leftOut.map((each) => each.event))
  expect(refs).toHaveLength(game.events.length)
  for (const { ref } of game.events) {
    expect(refs.filter((each) => each.entry.counter === ref.entry.counter &&
      each.entry.device === ref.entry.device &&
      each.version.counter === ref.version.counter &&
      each.version.device === ref.version.device && each.item === ref.item))
      .toEqual([ref])
  }
  return { ...result.success, text: written.success }
}

/** Assert the projection is complete. */
export const complete = (result: ExportResult) => {
  expect(result).toMatchObject({ _tag: ExportResultKind.enums.Complete })
}

/** Assert the projection is incomplete. */
export const incomplete = (result: ExportResult) => {
  expect(result).toMatchObject({ _tag: ExportResultKind.enums.Incomplete })
}

/** The projection's play and NP records, in file order. */
export const playRecords = (result: ExportResult) =>
  result.projection.records.filter((record) =>
    Predicate.isTagged(record, ExportRecordKind.enums.Play))
