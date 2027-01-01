import { assert } from "@effect/vitest"
import { Equal, Option, Result } from "effect"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import type { DeviceId } from "../../src/domain/ledger.ts"
import type { ScorerIntent } from "../../src/domain/scorer-intent.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { proposeAct } from "../../src/features/propose-act.ts"
import type { decideCommit } from "../../src/features/save-act.ts"
import { decodeLedger } from "../../src/format/handoff/index.ts"
import { root } from "./fixtures.ts"
import type { Issued, State } from "./save-search.ts"
import type { Simulation } from "./save-simulation.ts"

export const assertSaved = (
  state: State, file: string | undefined, tap: number, entry: GameEntry,
) => {
  assert(file !== undefined && state.copies.get(file)?.some((issue) =>
    issue.tap === tap && Equal.equals(issue.entry, entry)),
  "an act called saved is not in the file")
}

export const writtenCopies = (
  state: State, issue: Issued, publications: Simulation["publications"],
  fold: ReturnType<typeof memoizedFold>,
) => {
  const copies = new Map(state.copies)
  for (const { before, observed, after } of publications) {
    assert(before === observed && observed === state.file,
      "a write over another program's change")
    assert(before === (state.modelHeld ?? state.file), "the write did not use the held text")
    const ledger = fold(after)
    const prior = copies.get(before)
    assert(prior !== undefined, "the replaced text must be in the model")
    const written = [...prior, issue]
    assert(new Set(written.map(({ tap }) => tap)).size === written.length, "a tap twice in a text")
    assertIdentifierLaw(copies, written)
    assert(state.issued.includes(issue), "the written entry was not proposed")
    assert(Equal.equals(issue.entry.parents, [fold(before).head]), "the newest entry was bypassed")
    assert(Equal.equals(ledger.entries, [root, ...written.map(({ entry }) => entry)]) &&
      Equal.equals(ledger.head, issue.entry.id),
    "the published file does not match the model's appended entry")
    const proposedOn = copies.get(issue.on)
    assert(proposedOn !== undefined && !proposedOn.some(({ tap }) => tap === issue.tap),
      "an earlier proposal was in the file when this entry was proposed")
    assert(issue.on === before, "the proposal belongs to a different file image")
    copies.set(after, written)
  }
  return copies
}

const assertIdentifierLaw = (
  copies: State["copies"], written: ReadonlyArray<Issued>,
) => {
  for (const entries of copies.values()) {
    for (const left of entries) {
      for (const right of written) {
        if (left.entry.id.device === right.entry.id.device) {
          assert(left.tap === right.tap && Equal.equals(left.entry, right.entry),
            "one identifier names two acts")
        }
      }
    }
  }
}

export const memoizedFold = () => {
  const known = new Map<string, Game>()
  return (text: string): Game => {
    const cached = known.get(text)
    if (cached !== undefined) return cached
    const folded = Result.flatMap(decodeLedger(text), foldLedger)
    assert(Result.isSuccess(folded), "a text that does not fold")
    known.set(text, folded.success)
    return folded.success
  }
}

export const memoizedProposer = (): typeof proposeAct => {
  const cache = new Map<string, ReturnType<typeof proposeAct>>()
  return (entries: Iterable<GameEntry>, identifier: DeviceId, intent: ScorerIntent) => {
    const ledger = Array.from(entries)
    const key = JSON.stringify([ledger, identifier, intent])
    const cached = cache.get(key)
    if (cached !== undefined) return cached
    const answer = proposeAct(ledger, identifier, intent)
    cache.set(key, answer)
    return answer
  }
}

// This copy deliberately accepts a stale proposal and appends it as supplied.
// Reconsidering it would also stop the stale write in the normal decision.
export const writeStale: typeof decideCommit = (game, _intent, entry) =>
  Result.succeed(Option.some({
    ...game, head: entry.id, entries: [...game.entries, entry],
  }))
