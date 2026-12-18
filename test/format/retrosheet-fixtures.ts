import { Schema } from "effect"
import {
  ExportRecord, ExportRecordKind, ExportPlay, PitchSequenceItem,
} from "../../src/domain/export.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { batterPlay } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"

/** Record tags for the writer fixtures. */
export const kinds = ExportRecordKind.enums
/** Decode a fixture record, failing the test on an invalid value. */
export const readRecord = (value: unknown) =>
  decoded(Schema.decodeUnknownResult(ExportRecord)(value))
/** Decode a fixture's normalized play. */
export const readPlay = (value: unknown) =>
  decoded(Schema.decodeUnknownResult(ExportPlay)(value))
/** Decode one item of a fixture's pitch sequence. */
export const readItem = (value: unknown) =>
  decoded(Schema.decodeUnknownResult(PitchSequenceItem)(value))

/** A play line with the caller's overrides applied before decoding. */
export const playRecord = (more: Partial<typeof ExportRecord.Encoded> = {}) =>
  readRecord({
    _tag: kinds.Play, sources: [], inning: 1, team: Team.enums.HomeTeam,
    batterId: "h1", pitches: [], count: { balls: 0, strikes: 0 },
    play: batterPlay(BatterResult.enums.Strikeout, "h1"), ...more,
  })
