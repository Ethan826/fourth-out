// Ledgers folded and stepped row by row, for the worked examples driven
// through `step`: a table row as design section 13 writes it, the
// assertion of a replay's rows against a table, the events of a ledger
// from one entry on, the counts of a whole ledger, and the refusal for
// T05.
import { assert, expect } from "@effect/vitest"
import { Result } from "effect"
import type { EffectiveEvent, EventRef } from "../../src/domain/effective.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import {
  decodeGameEntry,
  type EncodedGameEntry,
  type GameEntry,
} from "../../src/domain/game-ledger.ts"
import type { Applied, GameState } from "../../src/domain/state.ts"
import { foldLedger } from "../../src/features/fold.ts"
import {
  LaterTranches,
  NotYetSupported,
  start,
  step,
  type Inconsistency,
} from "../../src/features/step.ts"
import { decoded } from "./issues.ts"
import { eventRef, showRef, view } from "./step.ts"

/** A table row: the reference, then Inn, Out, Bases, Score, Due, Count. */
export type Expected = readonly [
  string,
  string,
  number,
  string,
  string,
  string,
  string,
]

/** One row of a replay: the reference and the step's result. */
export interface Row {
  readonly ref: EventRef
  readonly result: Result.Result<Applied, Inconsistency>
}

/** A ledger's effective setup and events, folded, which must succeed. */
export const gameOf = (ledger: ReadonlyArray<EncodedGameEntry>) => {
  const entries: ReadonlyArray<GameEntry> = ledger.map((entry) =>
    decoded(decodeGameEntry(entry)),
  )
  return Result.match(foldLedger(entries), {
    onSuccess: (game) => game,
    onFailure: (refusals) =>
      assert.fail(`fold refused: ${JSON.stringify(refusals)}`),
  })
}

/** The rows of stepping through events, up to the first refusal. */
export const rowsFrom = (
  state: GameState,
  events: ReadonlyArray<EffectiveEvent<GameEvent>>,
): ReadonlyArray<Row> => {
  const rows: Array<Row> = []
  let current = state
  for (const event of events) {
    const result = step(current, event)
    rows.push({ ref: event.ref, result })
    if (Result.isFailure(result)) break
    current = result.success.after
  }
  return rows
}

/** The rows of a whole ledger from `start`. */
export const rowsOf = (
  ledger: ReadonlyArray<EncodedGameEntry>,
): ReadonlyArray<Row> => {
  const game = gameOf(ledger)
  const initial = Result.match(start(game.setup), {
    onSuccess: (state) => state,
    onFailure: (refusal) =>
      assert.fail(`start refused: ${JSON.stringify(refusal)}`),
  })
  return rowsFrom(initial, game.events)
}

/** The view of an applied row's state after, or a failure of the test. */
export const viewAfter = (row: Row | undefined) => {
  if (row === undefined) return assert.fail("no row")
  return Result.match(row.result, {
    onSuccess: (result) => view(result.after),
    onFailure: (refusal) =>
      assert.fail(`refused ${showRef(row.ref)}: ${JSON.stringify(refusal)}`),
  })
}

/** Asserts each row against the table, every field. */
export const expectRows = (
  rows: ReadonlyArray<Row>,
  table: ReadonlyArray<Expected>,
) => {
  expect(rows.map((row) => showRef(row.ref))).toEqual(
    table.map(([at]) => at.split(" ")[0]),
  )
  table.forEach(([, inn, out, bases, score, due, count], index) => {
    expect(viewAfter(rows[index])).toEqual({
      inn,
      out,
      bases,
      score,
      due,
      count,
    })
  })
}

/** The events of a ledger from entry counter `from` on. */
export const eventsFrom = (
  ledger: ReadonlyArray<EncodedGameEntry>,
  from: number,
) => gameOf(ledger).events.filter((each) => each.ref.entry.counter >= from)

/** The count after each event of a ledger's effective sequence. */
export const countsOf = (ledger: ReadonlyArray<EncodedGameEntry>) =>
  rowsOf(ledger)
    .map((row) => viewAfter(row).count)
    .join(", ")

/** The refused result of an event T05 scores. */
export const refusedForT05 = (text: string) =>
  Result.fail(
    new NotYetSupported({ event: eventRef(text), tranche: LaterTranches.T05 }),
  )
