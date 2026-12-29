import {
  Array as Arr, HashMap, HashSet, Iterable, Number, Option, Predicate, Result,
} from "effect"
import type { BatterMove, TrackedBatterEvent } from "../domain/batter-move.ts"
import type { EffectiveEvent, EventRef } from "../domain/effective.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import type { GameSetup } from "../domain/game.ts"
import type { Game, GameEntry } from "../domain/game-ledger.ts"
import type { EntryId } from "../domain/ledger.ts"
import type { PlayerId } from "../domain/players.ts"
import { ReplayOutcome, ReplayResult, type ReplayRow } from
  "../domain/replay.ts"
import { LedgerDoesNotFold, type Decided } from "./decision-checks.ts"
import { checkLedger, type Diagnostic, type CheckedLedger } from "./fold.ts"
import { effectiveGame } from "./game.ts"
import { gameOrder } from "./order.ts"
import { replay, type Replay } from "./replay.ts"
import type { Inconsistency } from "./step.ts"

type Checked = CheckedLedger<GameSetup, GameEvent>
type Fold = (entries: Iterable<GameEntry>) => Result.Result<Checked, Diagnostic>
type Play = (game: Game) => Replay
type Batters = HashMap.HashMap<EventRef, PlayerId>
type Candidate = Omit<BatterMove, "from">
type Applied = Extract<ReplayRow<Inconsistency>, {
  readonly _tag: typeof ReplayOutcome.enums.Applied
}>

interface Search {
  readonly pending: ReadonlyArray<Candidate>
  readonly known: Batters
}

type SearchResult = Result.Result<Search, LedgerDoesNotFold>

interface Cursor {
  readonly size: number
  readonly result: SearchResult
}

/**
 * List pitches, pickoff throws, runner plays, and observed counts that
 * would move to another batter, in the proposed game order. Pass the
 * same ledger used to make the decision. For the same `EventRef`, `from`
 * is the batter just before the event in the newest earlier ledger
 * whose replay applied it. Refused events, events after a refusal, and
 * events under a refused setup have no batter in that replay. The act's
 * own events are never listed.
 *
 * Returns `LedgerDoesNotFold` if the ledger fails to fold before or
 * after adding the proposed entry. See the click-entry design, “Backing
 * out,” including the additions of 2026-12-29.
 */
export const movedBy = (
  entries: Iterable<GameEntry>, decided: Decided,
): Result.Result<ReadonlyArray<BatterMove>, LedgerDoesNotFold> =>
  movedByWith(checkLedger, replay)(entries, decided)

/**
 * Find the same moves as `movedBy` using the supplied fold and replay.
 * For each tracked event, `from` is the batter just before the same
 * `EventRef` in the newest earlier ledger whose replay applied it.
 * Refused events, events after a refusal, and events under a refused
 * setup have no batter in that replay. The act's own events are never
 * listed.
 *
 * Returns `LedgerDoesNotFold` if the ledger fails to fold before or
 * after adding the proposed entry. See the click-entry design, “Backing
 * out,” including the additions of 2026-12-29.
 */
export const movedByWith = (fold: Fold, play: Play) => (
  entries: Iterable<GameEntry>, decided: Decided,
): Result.Result<ReadonlyArray<BatterMove>, LedgerDoesNotFold> =>
  Result.gen(function* () {
    const ledger = yield* checked(fold, entries)
    const before = effectiveGame(ledger)
    const after = yield* Result.map(
      checked(fold, Arr.append(before.entries, decided.entry)), effectiveGame,
    )
    const candidates = candidatesIn(after, decided)
    const order = gameOrder(ledger)
    const known = yield* history(fold, play, before, order, candidates)
    return Arr.getSomes(Arr.map(candidates, movedFrom(known)))
  })

const checked = (fold: Fold, entries: Iterable<GameEntry>) =>
  Result.mapError(fold(entries),
    (refusals) => new LedgerDoesNotFold({ refusals }))

const kinds = GameEventKind.enums

const trackedKinds = [
  kinds.Pitch, kinds.PickoffThrow, kinds.RunnerPlay, kinds.ObservedCount,
] as const

const trackedKind = (event: GameEvent): Option.Option<TrackedBatterEvent> =>
  Arr.findFirst(trackedKinds, (kind) => Predicate.isTagged(event, kind))

const isApplied = (row: ReplayRow<Inconsistency>): row is Applied =>
  Predicate.isTagged(row, ReplayOutcome.enums.Applied)
const isReplayed = Predicate.isTagged(ReplayResult.enums.Replayed)

const candidatesIn = (game: Game, decided: Decided): ReadonlyArray<Candidate> =>
  isReplayed(decided.replay)
    ? Arr.getSomes(Arr.zipWith(game.events, decided.replay.rows,
        candidateFor))
    : Arr.empty()

const candidateFor = (
  { ref, event }: EffectiveEvent<GameEvent>, row: ReplayRow<Inconsistency>,
): Option.Option<Candidate> =>
  isApplied(row)
    ? Option.map(trackedKind(event), candidate(ref, row))
    : Option.none()

const candidate = (event: EventRef, row: Applied) =>
  (kind: TrackedBatterEvent): Candidate =>
    ({ event, kind, to: row.before.plateAppearance.batter })

const battersIn = (played: Replay): Batters =>
  isReplayed(played)
    ? HashMap.fromIterable(Arr.map(Arr.filter(played.rows, isApplied),
        batterAt))
    : HashMap.empty()

const batterAt = ({ event, before }: Applied) =>
  [event, before.plateAppearance.batter] as const

const movedFrom = (known: Batters) =>
  (candidate: Candidate): Option.Option<BatterMove> => Option.map(
    Option.filter(HashMap.get(known, candidate.event),
      (from) => from !== candidate.to),
    (from) => ({ ...candidate, from }),
  )

const history = (
  fold: Fold, play: Play, before: Game, order: ReadonlyArray<EntryId>,
  candidates: ReadonlyArray<Candidate>,
): Result.Result<Batters, LedgerDoesNotFold> => {
  const initial = remember(
    { pending: candidates, known: HashMap.empty() }, play(before),
  )
  const result = Result.succeed(initial)
  const older = Iterable.unfold(
    { size: Arr.length(before.entries) - 1, result },
    previousPrefix(fold, play, before.entries, appendCounters(order)),
  )
  return Result.map(Iterable.reduce(older, result, latestSearch),
    ({ known }) => known)
}

const previousPrefix = (
  fold: Fold, play: Play, entries: Game["entries"],
  appends: HashSet.HashSet<number>,
) => (cursor: Cursor): Option.Option<readonly [SearchResult, Cursor]> => {
  if (cursor.size < 1 || searchDone(cursor.result)) return Option.none()
  return Option.map(Arr.get(entries, cursor.size), ({ id }) => advance(
    cursor, HashSet.has(appends, id.counter),
    searchPrefix(fold, play, entries, id, cursor.size),
  ))
}

const searchDone = (result: SearchResult): boolean =>
  Result.isFailure(result) || Arr.isReadonlyArrayEmpty(result.success.pending)

const advance = (
  { result, size }: Cursor, append: boolean,
  search: (seen: Search) => SearchResult,
): readonly [SearchResult, Cursor] => {
  const next = append ? result : Result.flatMap(result, search)
  return [next, { size: size - 1, result: next }]
}

const latestSearch = (_earlier: SearchResult, latest: SearchResult) => latest

/** Only versions written before the removed entry can occur in this prefix. */
const searchPrefix = (
  fold: Fold, play: Play, entries: Game["entries"], removed: EntryId,
  size: number,
) => (search: Search): SearchResult => {
  const pending = Arr.filter(search.pending,
    ({ event }) => event.version.counter < removed.counter)
  if (Arr.isReadonlyArrayEmpty(pending)) {
    return Result.succeed({ ...search, pending })
  }
  return Result.map(checked(fold, Arr.take(entries, size)), (ledger) =>
    remember({ ...search, pending }, play(effectiveGame(ledger))))
}

/** Keep the newest batter found and search older prefixes for the rest. */
const remember = ({ pending, known }: Search, played: Replay): Search => {
  const batters = battersIn(played)
  const [found, unknown] = Arr.partition(pending, findBatter(batters))
  return {
    pending: unknown,
    known: HashMap.union(known, HashMap.fromIterable(found)),
  }
}

const findBatter = (batters: Batters) => (candidate: Candidate) =>
  Result.map(
    Result.fromOption(HashMap.get(batters, candidate.event), () => candidate),
    (batter) => [candidate.event, batter] as const,
  )

interface AppendScan {
  readonly lowest: number
  readonly appends: HashSet.HashSet<number>
}

/** A record appended if no earlier-written record follows it in game order. */
const appendCounters = (order: ReadonlyArray<EntryId>) =>
  Arr.reduceRight(order, {
    lowest: Number.ReducerMin.initialValue, appends: HashSet.empty<number>(),
  }, markAppend).appends

const markAppend = (
  scan: AppendScan, { counter }: EntryId,
): AppendScan => counter <= scan.lowest
  ? { lowest: counter, appends: HashSet.add(scan.appends, counter) }
  : scan
