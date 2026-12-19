import { Array as Arr, Record as Rec, Result, String as Str } from "effect"
import type { GameEvent } from "../../src/domain/events.ts"
import { creditDifferences, creditsOf, statedCredits } from "./credit-oracle.ts"
import { placeCredits } from "./credit-placement.ts"
import { readCredits } from "./credit-text.ts"
import type { Row } from "./input.ts"
import { count, type Counts } from "./problem.ts"

/** A credited play and, when unread, the reason the old play was retained. */
export interface CreditedPlay {
  /** The play to replay, with all credits read or the original translation. */
  readonly event: GameEvent
  /** The unsupported form, or undefined when credits were read. */
  readonly unread?: string
}

/** Up to five row examples for each credit result or differing kind. */
export type CreditExamples = Record<string, Array<string>>

/** The report's limit on examples of any one result or unread form. */
export const creditExampleLimit = 5

/** Credit tallies are excluded from the per-play reading lists. */
export const isCreditCount = (name: string): boolean =>
  name.startsWith("credits") || ["putouts", "assists", "errors"].includes(name)

/** Replaces legacy credits only when the entire credit reading succeeds. */
export const creditPlay = (event: GameEvent, text: string): CreditedPlay =>
  Result.match(Result.flatMap(readCredits(text), (reading) =>
    placeCredits(event, reading)), {
    onFailure: (failure) => ({ event, unread: failure.detail }),
    onSuccess: (credited) => ({ event: credited }),
  })

/** Tallies exactly one status and each differing credit kind for a row. */
export const auditCredits = (
  play: CreditedPlay, row: Row, text: string, counts: Counts,
  examples: CreditExamples = Rec.empty(),
): void => {
  if (play.unread !== undefined) {
    record(counts, examples, "creditsNotRead", row, text)
    record(counts, examples, Str.ReducerConcat.combineAll([
      "creditsNotRead:", play.unread,
    ]), row, text)
    return
  }
  const differences = creditDifferences(play.event, row)
  if (differences.length === 0) {
    record(counts, examples, "creditsAgree", row, text)
    return
  }
  const evidence = Str.ReducerConcat.combineAll([
    text, " | derived ", JSON.stringify(creditsOf(play.event)),
    " | Chadwick ", JSON.stringify(statedCredits(row)),
  ])
  record(counts, examples, "creditsDiffer", row, evidence)
  for (const kind of differences) record(counts, examples, kind, row, evidence)
}

const record = (counts: Counts, examples: CreditExamples, kind: string,
  row: Row, evidence: string): void => {
  count(counts, kind)
  const existing = examples[kind] ?? Arr.empty()
  if (existing.length >= creditExampleLimit) return
  examples[kind] = [...existing, Str.ReducerConcat.combineAll([
    String(row.GAME_ID), ", EVENT_ID ", String(row.EVENT_ID), ", ", evidence,
  ])]
}
