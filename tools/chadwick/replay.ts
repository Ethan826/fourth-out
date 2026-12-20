import { Array as Arr, Predicate, Result } from "effect"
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

const device = DeviceId.make("chadwick-check")
const tagOf = ({ _tag }: { readonly _tag: string }) => _tag

/** Incremental replay of a single game's ledger (ruling 4). */
export class Replay {
  /** Root entry from the start decision. */
  readonly root: GameEntry
  /** Successfully applied events in game order, for one record entry. */
  readonly events: Array<GameEvent> = []
  /** Original plays keyed by zero-based ledger event item. */
  readonly originals = new Map<number, OriginalPlay>()
  /** Effective game after the most recent successful fold, if still current. */
  folded: Game | undefined
  /** Current state following the last applied event. */
  state: GameState

  constructor(entry: GameEntry, state: GameState) {
    this.root = entry
    this.state = state
  }

  /** Applies one event through the step at its exact ledger item. */
  apply(event: GameEvent): Result.Result<void, Untranslated> {
    const stepped = this.preview(event)
    if (Result.isFailure(stepped)) return Result.fail(stepped.failure)
    this.events.push(event)
    this.folded = undefined
    this.state = stepped.success
    return Result.void
  }

  /** Computes the next state at the same reference without recording it. */
  preview(event: GameEvent): Result.Result<GameState, Untranslated> {
    const id = this.recordId()
    const stepped = step(this.state, {
      event, ref: { entry: id, version: id, item: this.events.length },
      versions: [id],
    })
    if (Result.isFailure(stepped)) {
      return Result.fail(new Untranslated({ detail: tagOf(stepped.failure) }))
    }
    return Result.succeed(stepped.success.after)
  }

  /** Folds the complete applied ledger once and names a refusal. */
  fold(): Result.Result<void, Untranslated> {
    return Result.mapBoth(foldLedger(this.ledger()), {
      onSuccess: (game) => { this.folded = game },
      onFailure: (errors) => new Untranslated({
        detail: errors.map(tagOf).join(","),
      }),
    })
  }

  /** The record's identifier stays fixed while its event list grows. */
  private recordId() {
    return { device, counter: Counter.make(this.root.id.counter + 1) }
  }

  /** Builds the root and one record of all successfully applied events. */
  ledger(): ReadonlyArray<GameEntry> {
    if (!Arr.isReadonlyArrayNonEmpty(this.events)) return [this.root]
    return [this.root, {
      id: this.recordId(), parents: [this.root.id], act: {
        _tag: EntryKind.enums.Record, anchor: this.root.id, events: this.events,
      },
    }]
  }
}

/** Starts the replay using the core decision for a new game. */
export const beginReplay = (
  id: string, setup: GameSetup,
): Result.Result<Replay, Untranslated> =>
  Result.flatMap(Result.mapError(decideStart(device, GameId.make(id), setup),
    (error) => new Untranslated({ detail: tagOf(error) })), (decided) =>
    Predicate.isTagged(decided.replay, ReplayResult.enums.Replayed) ?
      Result.succeed(new Replay(decided.entry, decided.replay.initial)) :
      Result.fail(new Untranslated({ detail: tagOf(decided.replay.refusal) })))
