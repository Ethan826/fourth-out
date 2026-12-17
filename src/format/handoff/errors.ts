import { Data, type Option } from "effect"
import type { HandoffProblem } from "../../domain/handoff-problem.ts"

/** A value refused by the strict encoder (design section 11.3). */
export class EntryNotEncodable extends Data.TaggedError("EntryNotEncodable")<{
  /** Zero-based index of the first refused entry (design section 11.3). */
  readonly index: number
  /** The strict schema's message for that value (design section 11.3). */
  readonly reason: string
}> {}

/** The first line does not identify a handoff file (design section 5.6). */
export class NotHandoffFile extends Data.TaggedError("NotHandoffFile") {}

/** The header identifies a later handoff version (design section 5.6). */
export class NewerFormatVersion extends Data.TaggedError("NewerFormatVersion")<{
  /** The header's safe integer version, greater than 1 (section 5.6). */
  readonly found: number
  /** The latest version this reader understands (design section 5.6). */
  readonly supported: 1
}> {}

/** The final entry count is absent or disagrees (design section 11.3). */
export class HandoffIncomplete extends Data.TaggedError("HandoffIncomplete")<{
  /** The final count, or none without an exact count (section 11.3). */
  readonly stated: Option.Option<number>
  /** Lines after the header, excluding an exact final count (section 11.3). */
  readonly found: number
}> {}

/** The file has an exact count of zero and no entries (section 11.3). */
export class HandoffEmpty extends Data.TaggedError("HandoffEmpty") {}

/** The first entry line the reader cannot accept (design section 11.3). */
export class HandoffLineRefused extends Data.TaggedError("HandoffLineRefused")<{
  /** One-based physical line number, with the header at 1 (section 11.3). */
  readonly lineNumber: number
  /** The syntax, shape or spelling problem (design section 11.3). */
  readonly problem: HandoffProblem
  /** The schema message for an invalid entry, otherwise none (section 11.3). */
  readonly reason: Option.Option<string>
}> {}

/** All the reasons a handoff reader can refuse text (section 11.3). */
export type HandoffRefusal =
  | NotHandoffFile
  | NewerFormatVersion
  | HandoffIncomplete
  | HandoffEmpty
  | HandoffLineRefused
