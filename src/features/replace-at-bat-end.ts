import { Array as Arr, Equal, Option, Predicate, Result } from "effect"
import { AtBatLeftUnfinished } from "../domain/decisions.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import { EntryKind, type DeviceId, type EntryId } from "../domain/ledger.ts"
import { completesAtBat } from "../domain/plays.ts"
import { ReplayOutcome, ReplayResult } from "../domain/replay.ts"
import type { GameState } from "../domain/state.ts"
import { decideCorrect, type ActRefusal, type Decided } from "./decide.ts"

export { AtBatLeftUnfinished } from "../domain/decisions.ts"

/** Correct an older result with exactly one at-bat ending in its own half. */
export const replaceAtBatEnd = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
  named: EntryId,
  events: Arr.NonEmptyReadonlyArray<GameEvent>,
): Result.Result<Decided, ActRefusal | AtBatLeftUnfinished> => {
  if (!finishesAtEnd(events)) return unfinished(named)
  return Result.flatMap(
    decideCorrect(entries, device, named, {
      _tag: EntryKind.enums.Record, events,
    }),
    checkHalf(named),
  )
}

const unfinished = (named: EntryId) =>
  Result.fail(new AtBatLeftUnfinished({ named }))

const completes = (event: GameEvent): boolean =>
  Predicate.isTagged(event, GameEventKind.enums.BatterPlay) &&
  completesAtBat(event.result)

const finishesAtEnd = (events: Arr.NonEmptyReadonlyArray<GameEvent>) =>
  completes(Arr.lastNonEmpty(events)) &&
  !Arr.some(Arr.initNonEmpty(events), completes)

const checkHalf = (named: EntryId) => (decided: Decided) =>
  startsInSameHalf(decided) ? Result.succeed(decided) : unfinished(named)

/** A successful correction applied all events of its own version. */
const startsInSameHalf = ({ entry, replay }: Decided): boolean => {
  if (!Predicate.isTagged(replay, ReplayResult.enums.Replayed)) return false
  const starts = Arr.filterMap(replay.rows, (row) =>
    Predicate.isTagged(row, ReplayOutcome.enums.Applied) &&
    Equal.equals(row.event.version, entry.id)
      ? Result.succeed(row.before)
      : Result.failVoid)
  return Option.exists(Arr.head(starts), firstStartsWithLast(starts))
}

const firstStartsWithLast = (starts: ReadonlyArray<GameState>) =>
  (first: GameState): boolean => Option.exists(Arr.last(starts), (last) =>
    first.inning === last.inning && first.half === last.half)
