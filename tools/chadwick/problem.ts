import { Data } from "effect"

/** A record or row that cannot be translated by the approved readings. */
export class Untranslated extends Data.TaggedError("Untranslated")<{
  /** The named reason for declining the input. */
  readonly detail: string
}> {}

/** A tally of named readings, skips and inferences. */
export type Counts = Record<string, number>

/** Records one occurrence of a named reading or inference. */
export const count = (counts: Counts, name: string): void => {
  counts[name] = (counts[name] ?? 0) + 1
}

/** Merges per-play tallies into the game tally. */
export const addCounts = (counts: Counts, additions: Counts): void => {
  for (const [name, amount] of Object.entries(additions)) {
    counts[name] = (counts[name] ?? 0) + amount
  }
}
