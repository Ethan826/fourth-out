import { Data } from "effect"

/** A record or row that cannot be translated by the approved readings. */
export class Untranslated extends Data.TaggedError("Untranslated")<{
  /** The named reason for declining the input. */
  readonly detail: string
}> {}
