import { Array as Arr, Match, Option, Result } from "effect"
import {
  CounterExhausted,
  NothingToUndo,
  type RecordIntent,
} from "../domain/decisions.ts"
import type { GameEvent } from "../domain/events.ts"
import type { GameId, GameSetup } from "../domain/game.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import {
  Counter, EntryKind, RetractionCause,
  type Act, type Content, type DeviceId, type EntryId,
} from "../domain/ledger.ts"
import { undoCandidate } from "./force.ts"
import { checkLedger } from "./fold.ts"
import { effectiveGame } from "./game.ts"
import { ReplayResult } from "../domain/replay.ts"
import type { IllegalLineup } from "./step.ts"
import { replay } from "./replay.ts"
import {
  correctionTarget,
  finish,
  LedgerDoesNotFold,
  namedEntry,
  recordAnchor,
  type ActRefusal,
  type Decided,
  type DecisionContext,
} from "./decision-checks.ts"

export {
  CounterExhausted, EntryNotInLedger, NothingToUndo,
  RecordAfterError, RecordAfterSetupRefused,
  type RecordIntent, type RecordPlace,
} from "../domain/decisions.ts"
export {
  LedgerDoesNotFold, type ActRefusal, type Decided,
} from "./decision-checks.ts"

/**
 * Allocate the next counter for this device (event model, section 6.3).
 * The checked head holds the highest counter. Refuse at the safe limit.
 */
export const nextId = (
  { counter: highest }: EntryId,
  device: DeviceId,
): Result.Result<EntryId, CounterExhausted> =>
  highest === Number.MAX_SAFE_INTEGER
    ? Result.fail(new CounterExhausted({ highest }))
    : Result.succeed({ device, counter: Counter.make(highest + 1) })

/** Write the named game's root if its lineup cards are legal (section 8.10). */
export const decideStart = (
  device: DeviceId,
  game: GameId,
  setup: GameSetup,
): Result.Result<Decided, IllegalLineup> => {
  const id = { device, counter: Counter.make(1) }
  const entry: GameEntry = {
    id, parents: Arr.empty(), act: { _tag: EntryKind.enums.Setup, game, setup },
  }
  return Match.valueTags(replay({
    setup: { game, entry: id, version: id, setup, versions: [id] },
    events: Arr.empty(), head: id, entries: [entry],
  }), {
    [ReplayResult.enums.Replayed]: (played) =>
      Result.succeed({ entry, replay: played }),
    [ReplayResult.enums.SetupRefused]: ({ refusal }) => Result.fail(refusal),
  })
}

/** Append or insert a nonempty list of typed events (sections 5.4, 8.10). */
export const decideRecord = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
  { events, place }: RecordIntent,
): Result.Result<Decided, ActRefusal> =>
  decide(entries, device, (seen) => Result.gen(function* () {
    const anchor = yield* recordAnchor(seen, place)
    return yield* finish(seen.game, {
      ...envelope(seen),
      act: { _tag: EntryKind.enums.Record, anchor, events },
    })
  }))

/** Replace the in-force version of a subject (design sections 6.6, 8.10). */
export const decideCorrect = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
  named: EntryId,
  replacement: Content<GameSetup, GameEvent>,
): Result.Result<Decided, ActRefusal> =>
  decide(entries, device, (seen) => Result.gen(function* () {
    const found = yield* namedEntry(seen, named)
    const target = yield* correctionTarget(seen, found)
    return yield* finish(seen.game, {
      ...envelope(seen),
      act: { _tag: EntryKind.enums.Correct, target, replacement },
    })
  }))

/** Take the named act out of force (design sections 6.5, 8.10). */
export const decideRetract = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
  named: EntryId,
): Result.Result<Decided, ActRefusal> =>
  decide(entries, device, (seen) => Result.gen(function* () {
    const target = yield* namedEntry(seen, named)
    return yield* retract(seen, target.id, RetractionCause.enums.Scorer)
  }))

/**
 * Take back the ledger's undoable act in force with the highest entry
 * identifier, whoever wrote it. Sign the undo with `device`, or refuse
 * with NothingToUndo if there is no candidate (design sections 6.5, 8.10).
 */
export const decideUndo = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
): Result.Result<Decided, ActRefusal> =>
  decide(entries, device, (seen) =>
    Option.match(undoCandidate(seen.checked), {
      onNone: () => Result.fail(new NothingToUndo()),
      onSome: (target) => retract(seen, target, RetractionCause.enums.Undo),
    }))

/** Use the caller's iterator once and share the sealed input ledger. */
const decide = (
  entries: Iterable<GameEntry>,
  device: DeviceId,
  act: (context: DecisionContext) => Result.Result<Decided, ActRefusal>,
): Result.Result<Decided, ActRefusal> =>
  Result.gen(function* () {
    const checked = yield* Result.mapError(checkLedger(entries),
      (refusals) => new LedgerDoesNotFold({ refusals }))
    const game = effectiveGame(checked)
    const id = yield* nextId(game.head, device)
    return yield* act({ checked, game, id })
  })

const envelope = ({ game, id }: DecisionContext) =>
  ({ id, parents: [game.head] })

/** Retractions and undo have no events to validate (design section 6.5). */
const retract = (
  seen: DecisionContext,
  target: EntryId,
  cause: RetractionCause,
): Result.Result<Decided, ActRefusal> => {
  const act: Act<GameSetup, GameEvent> =
    { _tag: EntryKind.enums.Retract, target, cause }
  return finish(seen.game, { ...envelope(seen), act })
}
