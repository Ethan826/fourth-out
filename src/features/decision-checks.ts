import { Array as Arr, Data, Equal, Match, Option, Predicate, Result } from
  "effect"
import {
  EntryNotInLedger, RecordAfterError, RecordAfterSetupRefused,
  type CounterExhausted, type NothingToUndo,
  RecordPlace,
} from "../domain/decisions.ts"
import type { Game, GameEntry } from "../domain/game-ledger.ts"
import type { GameSetup } from "../domain/game.ts"
import type { GameEvent } from "../domain/events.ts"
import { EntryKind, type EntryId } from "../domain/ledger.ts"
import {
  ReplayOutcome, ReplayResult, type ReplayRow,
} from "../domain/replay.ts"
import { foldLedger, type CheckedLedger, type Diagnostic } from "./fold.ts"
import { currentVersion, inForceTable, versionsOf } from "./force.ts"
import { entryOf, keyOf, subjectOf } from "./ledger-index.ts"
import { entryBefore } from "./order.ts"
import {
  AnchorNotEvent, CorrectionOfRetracted, LedgerRefusalTag,
  type ReplacementKindMismatch, type RetractionOfRetracted,
  TargetKindMismatch,
} from "./refusals.ts"
import { replay, type Replay } from "./replay.ts"
import { indexOf } from "./sealed.ts"
import type { IllegalLineup, Inconsistency } from "./step.ts"

/** The input ledger failed its fold (design sections 6.9 and 8.10). */
export class LedgerDoesNotFold extends Data.TaggedError("LedgerDoesNotFold")<{
  /** The fold's refusals in canonical diagnostic order. */
  readonly refusals: Diagnostic
}> {}

/** A successful ledger write decision (design section 8.10). */
export interface Decided {
  /** The single ledger entry produced by the requested act. */
  readonly entry: GameEntry
  /** The replay after including the new entry in the ledger. */
  readonly replay: Replay
}

/** Why a scorer's act cannot write an entry (design section 8.10). */
export type ActRefusal =
  | LedgerDoesNotFold | CounterExhausted | EntryNotInLedger
  | AnchorNotEvent | TargetKindMismatch | CorrectionOfRetracted
  | ReplacementKindMismatch | RetractionOfRetracted | NothingToUndo
  | RecordAfterError | RecordAfterSetupRefused | IllegalLineup | Inconsistency

/** The inputs to checks for a proposed write (design section 8.10). */
export interface DecisionContext {
  /** The input ledger after the fold's structural and act checks. */
  readonly checked: CheckedLedger<GameSetup, GameEvent>
  /** The effective game derived from that checked history. */
  readonly game: Game
  /** The identifier assigned to the proposed entry. */
  readonly id: EntryId
}

/** Resolve an act's named entry before its other checks (section 8.10). */
export const namedEntry = (
  { checked }: DecisionContext,
  named: EntryId,
): Result.Result<GameEntry, EntryNotInLedger> =>
  Result.fromOption(entryOf(indexOf(checked), keyOf(named)),
    () => new EntryNotInLedger({ named }))

/** Resolves the anchor relative to the existing walk (sections 5.4, 6.7). */
export const recordAnchor = (seen: DecisionContext, place: RecordPlace) =>
  Match.valueTags(place, {
    [RecordPlace.enums.End]: () => Result.succeed(
      Option.match(Arr.last(seen.game.events), {
        onNone: () => seen.game.setup.entry,
        onSome: ({ ref }) => ref.entry,
      }),
    ),
    [RecordPlace.enums.Before]: ({ entry }) => Result.flatMap(
      namedEntry(seen, entry),
      () => Result.fromOption(entryBefore(seen.checked, entry),
        () => new AnchorNotEvent({ entry: seen.id, anchor: entry }))),
    [RecordPlace.enums.After]: ({ entry }) =>
      Result.map(namedEntry(seen, entry), ({ id }) => id),
  })

/** A correction targets the current version of a subject in force (6.6). */
export const correctionTarget = (
  { checked, id }: DecisionContext,
  named: GameEntry,
): Result.Result<EntryId, TargetKindMismatch | CorrectionOfRetracted> =>
  Result.gen(function* () {
    const subject = Option.getOrElse(
      subjectOf(indexOf(checked), keyOf(named.id)), () => named.id,
    )
    const active = inForceTable(checked)
    const versions = yield* Result.fromOption(versionsOf(checked, subject),
      () => new TargetKindMismatch({ entry: id, target: named.id }))
    yield* correctable(id, named.id, active)
    yield* correctable(id, subject, active)
    return currentVersion(versions, active).id
  })

/** Fold the proposed write, then check its own events (section 8.10). */
export const finish = (
  game: Game,
  entry: GameEntry,
): Result.Result<Decided, ActRefusal> =>
  Result.gen(function* () {
    const proposed = yield* Result.mapError(
      foldLedger(Arr.append(game.entries, entry)), writeRefusal,
    )
    const played = replay(proposed)
    yield* checkOwnEvents(played, entry)
    return { entry, replay: played }
  })

const correctable = (
  entry: EntryId, target: EntryId, active: (id: EntryId) => boolean,
) => active(target)
  ? Result.succeed(undefined)
  : Result.fail(new CorrectionOfRetracted({ entry, target }))

/** A proposed write uses the first diagnostic in fold order (section 6.9). */
const writeRefusal = (refusals: Diagnostic): ActRefusal =>
  Match.value(Arr.headNonEmpty(refusals)).pipe(
    Match.tags({
      [LedgerRefusalTag.enums.AnchorNotEvent]: (error) => error,
      [LedgerRefusalTag.enums.TargetKindMismatch]: (error) => error,
      [LedgerRefusalTag.enums.CorrectionOfRetracted]: (error) => error,
      [LedgerRefusalTag.enums.ReplacementKindMismatch]: (error) => error,
      [LedgerRefusalTag.enums.RetractionOfRetracted]: (error) => error,
    }),
    Match.orElse(() => new LedgerDoesNotFold({ refusals })),
  )

/** A write answers for its own events or lineup only (design section 8.10). */
const checkOwnEvents = (
  played: Replay,
  { id, act }: GameEntry,
): Result.Result<void, ActRefusal> =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: () => checkSetup(played),
    [EntryKind.enums.Record]: () => checkRecord(played, id),
    [EntryKind.enums.Correct]: ({ replacement }) =>
      Predicate.isTagged(replacement, EntryKind.enums.Setup)
        ? checkSetup(played)
        : checkRecord(played, id),
    [EntryKind.enums.Retract]: () => Result.succeed(undefined),
  })

const checkSetup = (played: Replay): Result.Result<void, IllegalLineup> =>
  Predicate.isTagged(played, ReplayResult.enums.SetupRefused)
    ? Result.fail(played.refusal)
    : Result.succeed(undefined)

/** Only the first non-applied row of the written version can refuse it. */
const checkRecord = (
  played: Replay, id: EntryId,
): Result.Result<void, ActRefusal> =>
  Match.valueTags(played, {
    [ReplayResult.enums.SetupRefused]: ({ refusal: { setup, version } }) =>
      Result.fail(new RecordAfterSetupRefused({ setup, version })),
    [ReplayResult.enums.Replayed]: ({ rows }) =>
      Option.match(Arr.findFirst(rows, failedWrite(id)), {
        onNone: () => Result.succeed(undefined),
        onSome: rowRefusal,
      }),
  })

type Row = ReplayRow<Inconsistency>

const failedWrite = (id: EntryId) => (row: Row): boolean =>
  Equal.equals(row.event.version, id) &&
  !Predicate.isTagged(row, ReplayOutcome.enums.Applied)

const rowRefusal = (row: Row): Result.Result<void, ActRefusal> =>
  Match.valueTags(row, {
    [ReplayOutcome.enums.Applied]: () => Result.succeed(undefined),
    [ReplayOutcome.enums.Refused]: ({ inconsistency }) =>
      Result.fail(inconsistency),
    [ReplayOutcome.enums.AfterError]: ({ refused }) =>
      Result.fail(new RecordAfterError({ refused })),
  })
