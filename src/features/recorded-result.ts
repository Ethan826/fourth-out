import { Array as Arr, Option, Predicate, Result } from "effect"
import {
  GameEventKind, type Comment, type GameEvent,
} from "../domain/events.ts"
import type { Game } from "../domain/game-ledger.ts"
import type { EntryId } from "../domain/ledger.ts"
import { BatterResult, completesAtBat } from "../domain/plays.ts"
import { ReplayOutcome, ReplayResult } from "../domain/replay.ts"
import type { RecordedResult } from "../domain/result-menu.ts"
import type { Replay } from "./replay.ts"

const eventKind = GameEventKind.enums
const resultKind = BatterResult.enums
const menuResults: ReadonlyArray<BatterResult> = [
  resultKind.Strikeout, resultKind.Walk, resultKind.IntentionalWalk,
  resultKind.HitByPitch,
]

/** Whether the event completes the batter's at-bat, even on a walk-off. */
export const completesAppearance = (event: GameEvent): boolean =>
  Predicate.isTagged(event, eventKind.BatterPlay) &&
  completesAtBat(event.result)

/**
 * Find the applied menu result in the named record or any of its versions.
 * It must be the sole completing play, with only comments after it in the
 * act. Use the replay of this same game.
 */
export const resultIn = (
  game: Game, played: Replay, named: EntryId,
): Option.Option<RecordedResult> => {
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return Option.none()
  }
  const act = Arr.filter(Arr.zip(game.events, played.rows), ([event]) =>
    Arr.contains(event.versions, named))
  const [prefix, tail] = Arr.span(act, ([event]) =>
    !completesAppearance(event.event))
  return Option.flatMap(Arr.head(tail), makeResult(prefix, Arr.drop(tail, 1)))
}

/**
 * Find the menu result only while it is the last non-comment effective
 * event, including when the latest events are refused. Use this game's
 * own replay.
 */
export const latestResult = (
  game: Game, played: Replay,
): Option.Option<RecordedResult> =>
  Option.flatMap(
    Arr.findLast(game.events, ({ event }) => !isComment(event)),
    ({ ref }) => resultIn(game, played, ref.entry),
  )

type Replayed = Extract<Replay, {
  readonly _tag: typeof ReplayResult.enums.Replayed
}>
type Joined = readonly [Game["events"][number], Replayed["rows"][number]]

const isComment = (event: GameEvent): event is typeof Comment.Type =>
  Predicate.isTagged(event, eventKind.Comment)
const isApplied = Predicate.isTagged(ReplayOutcome.enums.Applied)

const makeResult = (
  prefix: ReadonlyArray<Joined>, tail: ReadonlyArray<Joined>,
) =>
  ([play, row]: Joined): Option.Option<RecordedResult> => {
    const { event } = play
    if (!isApplied(row) || !Predicate.isTagged(event, eventKind.BatterPlay) ||
      !Arr.contains(menuResults, event.result)) return Option.none()
    const comments = Arr.filter(Arr.map(tail, ([each]) => each.event),
      isComment)
    if (Arr.length(comments) !== Arr.length(tail)) {
      return Option.none()
    }
    return Option.some({
      record: play.ref.entry, play: { ...play, event },
      before: row.before, after: row.after, prefix: appliedPrefix(prefix),
      comments,
    })
  }

const appliedPrefix = (prefix: ReadonlyArray<Joined>) =>
  Arr.filterMap(prefix, ([event, row]) => isApplied(row)
    ? Result.succeed({ event, before: row.before }) : Result.failVoid)
