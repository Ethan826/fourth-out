import { Schema, Struct } from "effect"
import type { GameEvent } from "./events.ts"
import { ExportHeader, type ExportRecord, type LeftOut } from "./export.ts"
import type { Half } from "./game.ts"

/** The date and game number supplied for a saved game's export. */
export const RetrosheetHeader = Schema.Struct(
  Struct.pick(ExportHeader.fields, ["date", "number"]),
)

/** The caller's header, with the identifier derived from the saved setup. */
export type RetrosheetHeader = Omit<ExportHeader, "id">

/** Whether a saved game's Retrosheet file needs a partial mark. */
export const RetrosheetStatus = Schema.Enum({
  Whole: "Whole",
  Partial: "Partial",
})

/** The replay position at the point where writing stops. */
export interface ExportStop {
  /** The one-based inning. */
  readonly inning: number
  /** The batting half of that inning. */
  readonly half: Half
  /** The outs in that half, zero before its first out. */
  readonly outs: number
}

/** A whole file, or the facts that accompany a partial file. */
export type RetrosheetFileStatus =
  | { readonly _tag: typeof RetrosheetStatus.enums.Whole }
  | {
    readonly _tag: typeof RetrosheetStatus.enums.Partial
    /** Whether the original game ended, including by a call. */
    readonly over: boolean
    /** Omissions other than comments or the game call, zero if none. */
    readonly missing: number
    /** Position before the first missing event, or the final state if none. */
    readonly stop: ExportStop
  }

/** An omission with the complete event that was not written. */
export interface RetrosheetOmission extends LeftOut {
  /** The effective event, including its entire payload. */
  readonly input: GameEvent
}

/** The proposed file name, classification, and omissions. */
export interface RetrosheetFileInfo {
  /** An ASCII basename including the extension and any partial mark. */
  readonly name: string
  /** Whether the file is partial and, if so, where it stops. */
  readonly status: RetrosheetFileStatus
  /** Omissions in game order, empty when every event is written. */
  readonly leftOut: ReadonlyArray<RetrosheetOmission>
}

/** The records to encode and the metadata to return with their text. */
export interface RetrosheetFilePlan extends RetrosheetFileInfo {
  /** Records in file order, including at least the opening records. */
  readonly records: ReadonlyArray<ExportRecord>
}

/** A saved game's encoded Retrosheet file and its metadata. */
export interface RetrosheetFile extends RetrosheetFileInfo {
  /** The exact file text, including the final line feed. */
  readonly text: string
}
