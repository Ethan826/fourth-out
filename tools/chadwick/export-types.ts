import { String as Str } from "effect"
import type { EventRef } from "../../src/domain/effective.ts"
import type { ExportResult, PlayRecord } from "../../src/domain/export.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import type { GameState } from "../../src/domain/state.ts"
import type { ExportRow } from "../../src/features/export-cursor.ts"
import type { Count } from "../../src/domain/pitch.ts"
import type { OriginalPlay } from "./replay.ts"
import type { Comparison } from "./compare.ts"
import type { Row } from "./input.ts"
import type { Counts } from "./problem.ts"

/** Unambiguous key for an effective event's entry, version and item. */
export const sourceKey = ({ entry, version, item }: EventRef) =>
  Str.ReducerConcat.combineAll([
    entryKey(entry), entryKey(version), String(item),
  ])

/** A device's UTF-16 length frames its text even when it contains colons. */
const entryKey = ({ counter, device }: EventRef["entry"]) =>
  `${String(counter)}:${String(Str.length(device))}:${device}`

/** A game's projection and encoded text, ready for Chadwick. */
export interface PreparedGame {
  /** Identifier of the game in the exported file. */
  readonly id: string
  /** Folded game, including exact effective references. */
  readonly game: Game
  /** Projection, including every omitted event. */
  readonly export: ExportResult
  /** Encoded event file text of this game. */
  readonly text: string
  /** Original plays by full effective reference, empty for synthetic games. */
  readonly originals: ReadonlyMap<string, OriginalPlay>
  /** Original file lines, empty for synthetic games. */
  readonly originalLines: ReadonlyArray<string>
}

/** Evidence for a comparison, with both sides' locations. */
export interface Evidence {
  /** The game identifier. */
  readonly game: string
  /** Original event number, absent for synthetic games. */
  readonly originalEventId?: string
  /** Original one-based file line, absent when unavailable. */
  readonly originalLineNumber?: number
  /** Original raw event-file line. */
  readonly originalLine?: string
  /** Exported event number, absent before pairing. */
  readonly exportedEventId?: string
  /** Exported line text, absent before encoding. */
  readonly exportedLine?: string
  /** One-based exported file line. */
  readonly exportedLineNumber?: number
  /** Exact sources of the exported record. */
  readonly sources: ReadonlyArray<EventRef>
}

/** One paired row and its replay checkpoints. */
export interface PairedPlay {
  /** The exported record. */
  readonly record: typeof PlayRecord.Type
  /** The applied play and its before and after states. */
  readonly applied: ExportRow
  /** The exported Chadwick row. */
  readonly row: Row
  /** Original row, absent for synthetic games. */
  readonly original: Row | undefined
  /** Count before the relevant pitch or at the award. */
  readonly count: Count
  /** Last pitch held on this line, absent if no new pitch was written. */
  readonly heldPitch: ExportRow | undefined
  /** Location of both plays. */
  readonly evidence: Evidence
}

/** One differing field, allowed only when a named rule applies. */
export interface Occurrence {
  /** Replay or original comparison and field name. */
  readonly kind: string
  /** Values compared. */
  readonly comparison: Comparison
  /** Rule allowing this difference, if any. */
  readonly allowed: string | undefined
  /** Exact play evidence. */
  readonly evidence: Evidence
}

/** Per-game outcome and all measured differences and omissions. */
export interface ExportCheck {
  /** Game identifier or inventory file when unreadable. */
  readonly game: string
  /** First result in ruling 11 order. */
  readonly kind: string
  /** Refusal details or first comparison evidence. */
  readonly detail: unknown
  /** Every differing field in row and comparison order. */
  readonly occurrences: ReadonlyArray<Occurrence>
  /** Counts of omissions by reason and event kind. */
  readonly leftOut: Counts
}

/** Paired plays and the end state of the effective replay. */
export interface PairedGame {
  /** All matched plays in exported file order. */
  readonly plays: ReadonlyArray<PairedPlay>
  /** State after the final effective event. */
  readonly final: GameState
}
