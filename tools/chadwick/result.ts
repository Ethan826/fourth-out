import type { GameState } from "../../src/domain/state.ts"
import type { FileRecord, Row } from "./input.ts"
import type { Counts } from "./problem.ts"
import { Record as Rec } from "effect"
import type { CreditExamples } from "./credit-check.ts"

/** One game's first result and the exact location of its evidence. */
export interface GameResult {
  /** Game identifier as written in its id record. */
  readonly game: string
  /** Result category, with refusal or field name when applicable. */
  readonly kind: string
  /** One-based event number, or zero before any matching play. */
  readonly eventId: number
  /** One-based record line, or zero when unavailable. */
  readonly lineNumber: number
  /** Original event text, or the non-play record's fields. */
  readonly text: string
  /** Chadwick's row, if available. */
  readonly stated: Row | undefined
  /** State at the comparison or refusal, if setup succeeded. */
  readonly derived: GameState | undefined
  /** Named readings, skips and inferences counted for this game. */
  readonly counts: Counts
  /** Number of matching rows after the one examined last. */
  readonly unexamined: number
  /** Named per-play readings and inferences with event and line locations. */
  readonly uses: ReadonlyArray<string>
  /** Bounded credit evidence by result, differing kind or unread form. */
  readonly creditExamples: CreditExamples
}

/** A result at a particular point in a game. */
export const gameResult = (
  game: string, kind: string, counts: Counts, unexamined: number,
  record?: FileRecord, row?: Row, state?: GameState,
  uses: ReadonlyArray<string> = [],
  creditExamples: CreditExamples = Rec.empty(),
): GameResult => ({
  game, kind, counts, unexamined, eventId: Number(row?.EVENT_ID ?? 0),
  lineNumber: record?.lineNumber ?? 0,
  text: record?.fields[0] === "play" ? record.fields[6] ?? "" :
    record?.fields.join(",") ?? "",
  stated: row, derived: state, uses, creditExamples,
})
