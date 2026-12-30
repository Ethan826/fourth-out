import { Array as Arr, Equal, Option, Predicate, Result } from "effect"
import { AtBatLeftUnfinished } from "../domain/decisions.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import { GameEndReason, GameStatusTag } from "../domain/game-status.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import { EntryKind, type DeviceId, type EntryId } from "../domain/ledger.ts"
import { ReplayOutcome, ReplayResult } from "../domain/replay.ts"
import { sameHalf } from "../domain/situation.ts"
import type { Applied } from "../domain/state.ts"
import { decideCorrect, type ActRefusal, type Decided } from "./decide.ts"
import { completesAppearance } from "./recorded-result.ts"

export { AtBatLeftUnfinished } from "../domain/decisions.ts"

/**
 * Replace the act that ended an older at-bat. Before reading the ledger,
 * require a completing play, runner play or dropped foul fly at the end,
 * allowing comments after it. No earlier play may complete an at-bat.
 * Return any correction refusal unchanged. The first event and the last
 * non-comment event must start in the same half. A non-completing play
 * must make the third out without a walk-off.
 *
 * See the click-entry design, “Backing out,” and event model section 8.10.
 */
export const replaceAtBatEnd = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
  named: EntryId,
  events: Arr.NonEmptyReadonlyArray<GameEvent>,
): Result.Result<Decided, ActRefusal | AtBatLeftUnfinished> => {
  const scoring = Arr.filter(events, isNotComment)
  return Option.match(Arr.last(scoring), {
    onNone: () => unfinished(named),
    onSome: (last) => replace(entries, device, named, events, scoring, last),
  })
}

const replace = (
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  events: Arr.NonEmptyReadonlyArray<GameEvent>,
  scoring: ReadonlyArray<GameEvent>, last: GameEvent,
) => {
  if (!canEndAtBat(last) || Arr.some(Arr.dropRight(scoring, 1),
    completesAppearance)) return unfinished(named)
  return Result.flatMap(
    decideCorrect(entries, device, named, {
      _tag: EntryKind.enums.Record, events,
    }),
    (decided) => endsAtBat(decided, events, last) ? Result.succeed(decided)
      : unfinished(named),
  )
}

const unfinished = (named: EntryId) =>
  Result.fail(new AtBatLeftUnfinished({ named }))

const canEndAtBat = (event: GameEvent): boolean =>
  Predicate.isTagged(event, GameEventKind.enums.BatterPlay) ||
  Predicate.isTagged(event, GameEventKind.enums.RunnerPlay)

const isNotComment = (event: GameEvent): boolean =>
  !Predicate.isTagged(event, GameEventKind.enums.Comment)

const endsAtBat = (
  { entry, replay }: Decided, events: ReadonlyArray<GameEvent>, last: GameEvent,
): boolean => {
  if (!Predicate.isTagged(replay, ReplayResult.enums.Replayed)) return false
  const applied = Arr.filter(replay.rows, (row) =>
    Predicate.isTagged(row, ReplayOutcome.enums.Applied))
  const rows = Arr.filter(applied, ({ event }) =>
    Equal.equals(event.version, entry.id))
  const lastIndex = Arr.findLastIndex(events, isNotComment)
  return Option.exists(Option.flatMap(lastIndex, (index) =>
    Arr.get(rows, index)), (end) =>
    Option.exists(Arr.head(rows), (first) => sameHalf(first.before, end.before))
      && (completesAppearance(last) || cutShort(end)))
}

const cutShort = ({ after: { status }, resolution }: Applied): boolean =>
  Option.exists(resolution, ({ thirdOut }) => Option.isSome(thirdOut)) &&
  !(Predicate.isTagged(status, GameStatusTag.enums.GameEnded) &&
    status.reason === GameEndReason.enums.WalkOff)
