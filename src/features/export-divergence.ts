import { Array as Arr, Option, Predicate } from "effect"
import {
  ruleOf, type BatterPlayDivergence, type PitchDivergence,
  type RuleDivergence, type SubstitutionDivergence,
} from "../domain/divergence.ts"
import { GameEventKind, type BatterPlay, type RunnerPlay } from
  "../domain/events.ts"
import { ExportRecordKind, type DivergenceRecord } from
  "../domain/export-records.ts"
import { PendingResult } from "../domain/pitch.ts"
import { lineCount, type ExportRow } from "./export-cursor.ts"

/** A recorded play before its mark and unwritten crossings are removed. */
export type RecordedPlay = typeof BatterPlay.Type | typeof RunnerPlay.Type

/** The mark to restore after normalizing a batter line, if it had one. */
export const batterMark = (
  play: RecordedPlay,
): Option.Option<typeof BatterPlayDivergence.Type> =>
  Predicate.isTagged(play, GameEventKind.enums.BatterPlay)
    ? play.divergence : Option.none()

const noteFields = (kind: RuleDivergence) => ({
  _tag: ExportRecordKind.enums.Divergence, sources: Arr.empty(),
  rule: ruleOf[kind],
})

/** A marked award names the replay count after the last pitch. */
export const batterNote = (
  play: RecordedPlay, { before }: ExportRow["row"],
): Option.Option<DivergenceRecord> =>
  Option.flatMap(batterMark(play), (kind) =>
    Option.map(lineCount(before.plateAppearance.count),
      (count) => ({ ...noteFields(kind), kind, count })))

/** A continuing pitch names the superseded terminal result. */
export const pitchNote = (
  { kind, umpireCount }: PitchDivergence, pending: PendingResult,
): Option.Option<DivergenceRecord> =>
  pending === PendingResult.enums.FourthBall ||
    pending === PendingResult.enums.ThirdStrike
    ? Option.some({ ...noteFields(kind), kind, umpireCount, pending })
    : Option.none()

/** Explain a re-entry immediately after its substitution record. */
export const reentryNote = (
  kind: typeof SubstitutionDivergence.Type,
): DivergenceRecord => ({ ...noteFields(kind), kind })
