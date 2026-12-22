import { expect } from "@effect/vitest"
import { Match, Predicate, Result } from "effect"
import {
  decodeGameEntry, type EncodedGameEntry, type GameEntry,
} from "../../src/domain/game-ledger.ts"
import { EntryKind, RetractionCause, type EntryId } from
  "../../src/domain/ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import {
  decideCorrect, decideRecord, decideRetract, decideStart, decideUndo,
  type Decided, type RecordPlace,
} from "../../src/features/decide.ts"
import type { Replay } from "../../src/features/replay.ts"
import { start } from "../../src/features/start.ts"
import { afterEntry, end, success } from "./decisions.ts"
import { decoded } from "./issues.ts"
import { show } from "./ledger.ts"
import { gameOf, rowsFrom } from "./step-rows.ts"

/** Drive an encoded fixture through the scorer's acts, checking each entry. */
export const writeWorked = (
  fixture: ReadonlyArray<EncodedGameEntry>,
  places: Readonly<Record<number, RecordPlace>> = {},
  everyWrite = false,
): ReadonlyArray<GameEntry> => {
  const ledger: Array<GameEntry> = []
  let played: Replay | undefined
  for (const encoded of fixture) {
    const expected = decoded(decodeGameEntry(encoded))
    const place = places[expected.id.counter]
    const decided = apply(ledger, expected, place, played)
    expect(decided.entry).toEqual(expected)
    ledger.push(decided.entry)
    played = decided.replay
    if (everyWrite) expectWorkedReplay(fixture.slice(0, ledger.length), played)
  }
  if (!everyWrite && played) expectWorkedReplay(fixture, played)
  return ledger
}

/** Compare every replay row to explicit step calls, including flags. */
export const expectWorkedReplay = (
  fixture: ReadonlyArray<EncodedGameEntry>,
  played: Replay,
) => {
  const game = gameOf(fixture)
  const initial = success(start(game.setup))
  const steps = rowsFrom(initial, game.events)
  let before = initial
  const rows = game.events.map(({ ref }, index) => {
    const row = steps[index]
    if (row === undefined) {
      return { _tag: ReplayOutcome.enums.AfterError, event: ref,
        refused: steps.at(-1)?.ref }
    }
    if (Result.isFailure(row.result)) {
      return { _tag: ReplayOutcome.enums.Refused, event: ref,
        inconsistency: row.result.failure }
    }
    const applied = { _tag: ReplayOutcome.enums.Applied, event: ref, before,
      ...row.result.success }
    before = row.result.success.after
    return applied
  })
  expect(played).toEqual({
    _tag: ReplayResult.enums.Replayed, initial, rows, divergences: [],
  })
}

const placeFor = (
  root: GameEntry | undefined,
  played: Replay | undefined,
  anchor: EntryId,
): RecordPlace => {
  const last = played && Predicate.isTagged(played, ReplayResult.enums.Replayed)
    ? played.rows.at(-1)?.event.entry : undefined
  const endAnchor = last ?? root?.id
  return endAnchor && show(endAnchor) === show(anchor)
    ? end : afterEntry(show(anchor))
}

const apply = (
  ledger: ReadonlyArray<GameEntry>, { act, id }: GameEntry,
  place: RecordPlace | undefined,
  played: Replay | undefined,
): Decided =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: ({ game, setup }) =>
      success(decideStart(id.device, game, setup)),
    [EntryKind.enums.Record]: ({ anchor, events }) =>
      success(decideRecord(ledger, id.device, {
        events, place: place ?? placeFor(ledger[0], played, anchor),
      })),
    [EntryKind.enums.Correct]: ({ target, replacement }) =>
      success(decideCorrect(ledger, id.device, target, replacement)),
    [EntryKind.enums.Retract]: ({ target, cause }) =>
      success(cause === RetractionCause.enums.Undo
        ? decideUndo(ledger, id.device)
        : decideRetract(ledger, id.device, target)),
  })
