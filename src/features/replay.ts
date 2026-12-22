import { Array as Arr, Match, Option, Predicate, Result } from "effect"
import type { EffectiveEvent, EventRef } from "../domain/effective.ts"
import type { GameEvent } from "../domain/events.ts"
import type { Game } from "../domain/game-ledger.ts"
import {
  EventNotReplayed,
  ReplayOutcome,
  ReplayResult,
  StateAfterRefusal,
  StateOfRefusedSetup,
  type NoStateAt,
  type ReplayOf,
  type ReplayRow,
} from "../domain/replay.ts"
import type { GameState } from "../domain/state.ts"
import { divergencesOf } from "./divergence.ts"
import { keyOf } from "./ledger-index.ts"
import { start } from "./start.ts"
import { step, type IllegalLineup, type Inconsistency } from "./step.ts"

export {
  EventNotReplayed, StateAfterRefusal, StateOfRefusedSetup, type NoStateAt,
} from "../domain/replay.ts"

/** A game's replay with the start and step refusals (design section 8.7). */
export type Replay = ReplayOf<IllegalLineup, Inconsistency>

/** Start and step through the effective events (design sections 8.2, 8.7). */
export const replay = (game: Game): Replay =>
  Result.match(start(game.setup), {
    onFailure: refusedSetup(game.events),
    onSuccess: replayEvents(game.events),
  })

/** State after an exact reference, or at the start for none (section 8.7). */
export const stateAt = (
  played: Replay,
  after: Option.Option<EventRef>,
): Result.Result<GameState, NoStateAt> =>
  Match.valueTags(played, {
    [ReplayResult.enums.SetupRefused]: ({ refusal }) => noSetupState(refusal),
    [ReplayResult.enums.Replayed]: ({ initial, rows }) =>
      Option.match(after, {
        onNone: () => Result.succeed(initial),
        onSome: stateAfter(rows),
      }),
  })

/** The last derived state or the refused setup (design section 8.7). */
export const currentState = (
  played: Replay,
): Result.Result<GameState, StateOfRefusedSetup> =>
  Match.valueTags(played, {
    [ReplayResult.enums.SetupRefused]: ({ refusal }) => noSetupState(refusal),
    [ReplayResult.enums.Replayed]: ({ initial, rows }) =>
      Result.succeed(lastState(initial, rows)),
  })

/** The state while stepping, or the first refused event once stepping stops. */
type Cursor = Result.Result<GameState, EventRef>
type Row = ReplayRow<Inconsistency>
type Scan = readonly [Cursor, Row]

const eventRef = (each: EffectiveEvent<GameEvent>): EventRef => each.ref

/** A refused setup still lists every event (design section 8.7). */
const refusedSetup = (events: Game["events"]) =>
  (refusal: IllegalLineup): Replay => ({
    _tag: ReplayResult.enums.SetupRefused,
    refusal,
    events: Arr.map(events, eventRef),
  })

/** One row per effective event, preserving game order (section 8.7). */
const replayEvents = (events: Game["events"]) =>
  (initial: GameState): Replay => {
    const [, rows] = Arr.mapAccum(events, Result.succeed(initial), scanEvent)
    return {
      _tag: ReplayResult.enums.Replayed,
      initial,
      rows,
      divergences: divergencesOf(events, rows),
    }
  }

/** Keep the first error in the cursor so no later event can step (8.7). */
const scanEvent = (cursor: Cursor, event: EffectiveEvent<GameEvent>): Scan =>
  Result.match(cursor, {
    onSuccess: (before) => stepRow(before, event),
    onFailure: (refused) => [
      cursor,
      { _tag: ReplayOutcome.enums.AfterError, event: event.ref, refused },
    ],
  })

/** Transfer the entire step result to the row (design section 8.2). */
const stepRow = (before: GameState, input: EffectiveEvent<GameEvent>): Scan =>
  Result.match(step(before, input), {
    onFailure: (inconsistency) => [
      Result.fail(input.ref),
      { _tag: ReplayOutcome.enums.Refused, event: input.ref, inconsistency },
    ],
    onSuccess: ({ after, resolution }) => [
      Result.succeed(after),
      { _tag: ReplayOutcome.enums.Applied, event: input.ref, before, after,
        resolution },
    ],
  })

const noSetupState = ({ setup, version }: IllegalLineup) =>
  Result.fail(new StateOfRefusedSetup({ setup, version }))

/** Match the entry, version and zero-based item (design section 8.7). */
const isEvent = (event: EventRef) => (row: Row): boolean =>
  event.item === row.event.item &&
  keyOf(event.entry) === keyOf(row.event.entry) &&
  keyOf(event.version) === keyOf(row.event.version)

const stateAfter = (rows: ReadonlyArray<Row>) => (event: EventRef) =>
  Option.match(Arr.findFirst(rows, isEvent(event)), {
    onNone: () => Result.fail(new EventNotReplayed({ event })),
    onSome: stateOfRow,
  })

/** The refused row names itself as the reason there is no after-state. */
const stateOfRow = (row: Row): Result.Result<GameState, StateAfterRefusal> =>
  Match.valueTags(row, {
    [ReplayOutcome.enums.Applied]: ({ after }) => Result.succeed(after),
    [ReplayOutcome.enums.Refused]: ({ event }) =>
      Result.fail(new StateAfterRefusal({ event, refused: event })),
    [ReplayOutcome.enums.AfterError]: ({ event, refused }) =>
      Result.fail(new StateAfterRefusal({ event, refused })),
  })

const isApplied = (row: Row) =>
  Predicate.isTagged(row, ReplayOutcome.enums.Applied)

/** Before the first refusal, after the final event, or before any event. */
const lastState = (initial: GameState, rows: ReadonlyArray<Row>): GameState =>
  Option.match(Arr.findLast(rows, isApplied), {
    onNone: () => initial,
    onSome: ({ after }) => after,
  })
