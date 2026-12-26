import { Array as Arr, HashMap, Option, Predicate, Result } from "effect"
import type { GameEvent } from "../../src/domain/events.ts"
import { GameId, type GameSetup } from "../../src/domain/game.ts"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import { Counter, DeviceId, EntryKind } from "../../src/domain/ledger.ts"
import type { GameState } from "../../src/domain/state.ts"
import { ReplayResult } from "../../src/domain/replay.ts"
import { decideStart } from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { step } from "../../src/features/step.ts"
import { Untranslated } from "./problem.ts"
import type { FileRecord, Row } from "./input.ts"

/** Original location and row of an applied play event. */
export interface OriginalPlay {
  /** One-based original file line and decoded fields. */
  readonly record: FileRecord
  /** Original Chadwick row. */
  readonly row: Row
}

/** Incremental replay of one game's ledger. */
export interface Replay {
  /** Root entry from the start decision. */
  readonly root: GameEntry
  /** Successfully applied events in game order, for one record entry. */
  readonly events: ReadonlyArray<GameEvent>
  /** Original plays keyed by zero-based ledger event item. */
  readonly originals: HashMap.HashMap<number, OriginalPlay>
  /** Effective game after the most recent successful fold, if still current. */
  readonly folded: Game | undefined
  /** Current state following the last applied event. */
  readonly state: GameState
}

/** The next replay and any refusal from folding its ledger. */
export interface ReplayFold {
  /** Replay with a folded game only when the fold succeeded. */
  readonly replay: Replay
  /** Named refusal, absent on success. */
  readonly refusal: Option.Option<Untranslated>
}

const device = DeviceId.make("chadwick-check")
const tagOf = ({ _tag }: { readonly _tag: string }) => _tag

/** Starts the replay using the core decision for a new game. */
export const beginReplay = (
  id: string, setup: GameSetup,
): Result.Result<Replay, Untranslated> => {
  const started = decideStart(device, GameId.make(id), setup)
  return Result.flatMap(Result.mapError(started, refusal), fromStart)
}

/** Applies one event at its exact ledger item and invalidates the fold. */
export const applyEvent = (
  replay: Replay, event: GameEvent,
): Result.Result<Replay, Untranslated> => {
  const applied = (state: GameState): Replay => ({
    ...replay, events: Arr.append(replay.events, event), state,
    folded: undefined,
  })
  return Result.map(previewEvent(replay, event), applied)
}

/** Computes the next state at the same reference without recording it. */
export const previewEvent = (
  replay: Replay, event: GameEvent,
): Result.Result<GameState, Untranslated> => {
  const id = recordId(replay)
  const stepped = step(replay.state, {
    event, ref: { entry: id, version: id, item: Arr.length(replay.events) },
    versions: [id],
  })
  const stateAfter = ({ after }: { readonly after: GameState }) => after
  return Result.mapBoth(stepped, { onSuccess: stateAfter, onFailure: refusal })
}

/** Folds the applied ledger and clears the folded game on refusal. */
export const foldReplay = (replay: Replay): ReplayFold => {
  const accept = (folded: Game) =>
    ({ replay: { ...replay, folded }, refusal: Option.none() })
  const refuse = (errors: ReadonlyArray<{ readonly _tag: string }>) => {
    const detail = Arr.join(Arr.map(errors, tagOf), ",")
    return { replay: { ...replay, folded: undefined },
      refusal: Option.some(new Untranslated({ detail })) }
  }
  return Result.match(foldLedger(replayLedger(replay)), {
    onSuccess: accept, onFailure: refuse,
  })
}

/** Lists the root and, when nonempty, one record of all applied events. */
export const replayLedger = (replay: Replay): ReadonlyArray<GameEntry> => {
  const { root, events } = replay
  if (!Arr.isReadonlyArrayNonEmpty(events)) return [root]
  return [root, {
    id: recordId(replay), parents: [root.id], act: {
      _tag: EntryKind.enums.Record, anchor: root.id, events,
    },
  }]
}

const refusal = (error: { readonly _tag: string }): Untranslated =>
  new Untranslated({ detail: tagOf(error) })

const fromStart = (
  decided: Result.Result.Success<ReturnType<typeof decideStart>>,
) =>
  Predicate.isTagged(decided.replay, ReplayResult.enums.Replayed) ?
    Result.succeed({
      root: decided.entry, state: decided.replay.initial, events: Arr.empty(),
      originals: HashMap.empty<number, OriginalPlay>(), folded: undefined,
    }) : Result.fail(refusal(decided.replay.refusal))

/** The record's identifier stays fixed while its event list grows. */
const recordId = ({ root }: Replay) =>
  ({ device, counter: Counter.make(root.id.counter + 1) })
