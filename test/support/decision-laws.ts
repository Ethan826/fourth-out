import { expect } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { RecordPlace } from "../../src/domain/decisions.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { EntryKind, type DeviceId, type EntryId } from
  "../../src/domain/ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { decideUndo } from "../../src/features/decide.ts"
import { checkLedger, foldLedger } from "../../src/features/fold.ts"
import { gameOrder } from "../../src/features/order.ts"
import {
  StateAfterRefusal, replay, stateAt, type Replay,
} from "../../src/features/replay.ts"
import { sameId, type GameModel } from "./decision-model.ts"
import { success } from "./decisions.ts"
import type { Command } from "./generated-decisions.ts"

/** One accepted before-insert and the entry it originally preceded (6.7). */
export interface BeforeInsert {
  readonly inserted: EntryId
  readonly named: EntryId
}

/** Unwrap the rows of a game whose setup is legal (design section 8.7). */
export const expectRows = (played: Replay) =>
  Predicate.isTagged(played, ReplayResult.enums.Replayed)
    ? played.rows : expect.unreachable("expected a valid setup")

/** Check every event prefix, including boundaries within one entry (8.7). */
export const checkPrefixes = (game: Game, expected: GameModel["played"]) => {
  const played = replay(game)
  expect(stateAt(played, Option.none()))
    .toEqual(Result.succeed(expected.initial))
  for (const [index, event] of game.events.entries()) {
    const prefix = replay({ ...game, events: game.events.slice(0, index + 1) })
    const row = expected.rows[index] ?? expect.unreachable("missing model row")
    expect(expectRows(prefix).at(-1)).toEqual(row)
    const state = Predicate.isTagged(row, ReplayOutcome.enums.Applied)
      ? Result.succeed(row.after)
      : Result.fail(new StateAfterRefusal({
        event: event.ref,
        refused: Predicate.isTagged(row, ReplayOutcome.enums.AfterError)
          ? row.refused : row.event,
      }))
    expect(stateAt(played, Option.some(event.ref))).toEqual(state)
  }
}

/** An immediate undo restores the scorer's view and retains versions (L8). */
export const checkRestored = (
  before: GameModel, next: GameModel, device: DeviceId,
) => {
  const undo = success(decideUndo(next.game.entries, device))
  expect(undo.entry.act).toMatchObject({ target: next.game.head })
  const folded = success(foldLedger([...next.game.entries, undo.entry]))
  expect(scorerView(folded)).toEqual(scorerView(before.game))
  expect(undo.replay).toEqual(before.played)
  const written = next.game.entries.at(-1)
  if (written && Predicate.isTagged(written.act, EntryKind.enums.Correct)) {
    const versions = Predicate.isTagged(written.act.replacement,
        EntryKind.enums.Setup)
      ? folded.setup.versions
      : folded.events.find((event) =>
        event.versions.some((id) => sameId(id, written.id)))?.versions
    expect(versions).toContainEqual(written.id)
  }
}

/** Inserts and later intervening nodes obey the walk with tombstones (L10). */
export const checkWalk = (
  { game, walk }: GameModel, command: Command, inserts: Array<BeforeInsert>,
) => {
  expect(gameOrder(success(checkLedger(game.entries)))).toEqual(walk)
  if (command.kind === "write" &&
      Predicate.isTagged(command.intent.place, RecordPlace.enums.Before)) {
    const named = command.intent.place.entry
    const position = walk.findIndex((id) => sameId(id, named))
    expect(walk[position - 1]).toEqual(game.head)
    inserts.push({ inserted: game.head, named })
  }
  for (const { inserted, named } of inserts) {
    const start = walk.findIndex((id) => sameId(id, inserted))
    const end = walk.findIndex((id) => sameId(id, named))
    expect(start).toBeLessThan(end)
    for (const intervening of walk.slice(start + 1, end)) {
      expect(descendsFrom(game, intervening, inserted)).toBe(true)
    }
  }
}

const scorerView = (game: Game) => ({
  setup: { ...game.setup, versions: [] },
  events: game.events.map(({ ref, event }) => ({ ref, event })),
})

const descendsFrom = (game: Game, child: EntryId, ancestor: EntryId) => {
  let current = child
  while (!sameId(current, ancestor)) {
    const entry = game.entries.find(({ id }) => sameId(id, current))
    if (!entry ||
        !Predicate.isTagged(entry.act, EntryKind.enums.Record)) {
      return false
    }
    current = entry.act.anchor
  }
  return true
}
