import { Array as Arr, Record as Rec, Result, String as Str } from "effect"
import type { GameEvent } from "../../src/domain/events.ts"
import { creditDifferences, creditsOf, statedCredits } from "./credit-oracle.ts"
import { placeCredits } from "./credit-placement.ts"
import { readCredits } from "./credit-text.ts"
import type { Row } from "./input.ts"
import { reportJson } from "./report-json.ts"
import { counted, tallyNames, type Counted } from "./tally.ts"

/** A credited play and, when unread, the reason the old play was retained. */
export interface CreditedPlay {
  /** The play to replay, with all credits read or the original translation. */
  readonly event: GameEvent
  /** The unsupported form, or undefined when credits were read. */
  readonly unread?: string
}

/** Up to five row examples for each credit result or differing kind. */
export type CreditExamples = Readonly<Record<string, ReadonlyArray<string>>>

/** The report's limit on examples of any one result or unread form. */
export const creditExampleLimit = 5

/** Credit tallies are excluded from the per-play reading lists. */
export const isCreditCount = (name: string): boolean =>
  Str.startsWith(name, "credits") ||
    Arr.contains(["putouts", "assists", "errors"], name)

/** Replaces legacy credits only when the entire credit reading succeeds. */
export const creditPlay = (event: GameEvent, text: string): CreditedPlay =>
  Result.match(Result.flatMap(readCredits(text), (reading) =>
    placeCredits(event, reading)), {
    onFailure: (failure) => ({ event, unread: failure.detail }),
    onSuccess: (credited) => ({ event: credited }),
  })

/** Tallies exactly one status and each differing credit kind for a row. */
export const auditCredits = (
  play: CreditedPlay, row: Row, text: string,
): Counted<CreditExamples> => {
  if (play.unread !== undefined) {
    const unread = `creditsNotRead:${play.unread}`
    return record(row, text, ["creditsNotRead", unread])
  }
  const differences = creditDifferences(play.event, row)
  if (Arr.isReadonlyArrayEmpty(differences)) {
    return record(row, text, ["creditsAgree"])
  }
  const evidence = Str.ReducerConcat.combineAll([
    text, " | derived ", reportJson(creditsOf(play.event)),
    " | Chadwick ", reportJson(statedCredits(row)),
  ])
  return record(row, evidence, Arr.prepend(differences, "creditsDiffer"))
}

/** Adds a play's evidence, keeping the first five examples of each kind. */
export const addCreditExamples = (
  existing: CreditExamples, play: CreditExamples,
): CreditExamples => Rec.reduce(play, existing, retainExamples)

const retainExamples = (
  existing: CreditExamples, additions: ReadonlyArray<string>, kind: string,
): CreditExamples => {
  const previous = existing[kind] ?? Arr.empty()
  const available = creditExampleLimit - Arr.length(previous)
  if (available <= 0) return existing
  const kept = Arr.appendAll(previous, Arr.take(additions, available))
  return Rec.set(existing, kind, kept)
}

const record = (
  row: Row, evidence: string, kinds: ReadonlyArray<string>,
): Counted<CreditExamples> => {
  const location = `${String(row.GAME_ID)}, EVENT_ID ${String(row.EVENT_ID)}`
  const example = `${location}, ${evidence}`
  const examples = Rec.fromEntries(Arr.map(kinds, (kind) => [kind, [example]]))
  return counted(examples, tallyNames(...kinds))
}
