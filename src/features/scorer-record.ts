import { Array as Arr, Match, Option, Predicate, Result } from "effect"
import { ClickResultKind, type ClickActResult } from "../domain/click-play.ts"
import {
  RecordAfterError, RecordAfterSetupRefused, RecordPlace,
} from "../domain/decisions.ts"
import type { EffectiveEvent, EventIdentity } from "../domain/effective.ts"
import type { GameEvent } from "../domain/events.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import type { DeviceId, EntryId } from "../domain/ledger.ts"
import { PitchActKind, type PitchActResult } from "../domain/pitch-act.ts"
import {
  ReplayOutcome, ReplayResult, type ReplayRow,
} from "../domain/replay.ts"
import type {
  ScorerIntentKind, ScorerIntent,
} from "../domain/scorer-intent.ts"
import type { GameState } from "../domain/state.ts"
import { actFor } from "./click-act.ts"
import { decideRecord, LedgerDoesNotFold, nextId } from "./decide.ts"
import { foldLedger } from "./fold.ts"
import { pitchActFor } from "./pitch-act.ts"
import { replay, type Replay } from "./replay.ts"
import type { Inconsistency } from "./step.ts"

type IntentKinds = typeof ScorerIntentKind.enums
type PitchIntent = Extract<ScorerIntent, {
  readonly _tag: IntentKinds["Pitch"]
}>
type ClickIntent = Extract<ScorerIntent, {
  readonly _tag: IntentKinds["Click"]
}>

type PitchDecision = PitchActResult<Inconsistency>
type ClickDecision = ClickActResult<Inconsistency>
type Row = ReplayRow<Inconsistency>
type EndState = Result.Result<
  GameState, RecordAfterError | RecordAfterSetupRefused
>

/** Check the end before trying a typed pitch, then record its whole act. */
export const recordPitch = (
  entries: ReadonlyArray<GameEntry>, opening: DeviceId, intent: PitchIntent,
) => Result.gen(function* () {
  const { state, identity } = yield* readyEnd(entries, opening)
  const pitch = yield* readyPitch(
    pitchActFor(state, intent.pitch, intent.umpireCount, identity),
  )
  return yield* recordAtEnd(entries, opening, pitch.events)
})

/** Check the end before trying a click, then record its play and any pitch. */
export const recordClick = (
  entries: ReadonlyArray<GameEntry>, opening: DeviceId, intent: ClickIntent,
) => Result.gen(function* () {
  const { state, identity } = yield* readyEnd(entries, opening)
  const click = yield* readyClick(
    actFor(state, intent.click, intent.entry, intent.answers, identity),
  )
  return yield* recordAtEnd(entries, opening, click.events)
})

const readyPitch = (decision: PitchDecision) =>
  Predicate.isTagged(decision, PitchActKind.enums.Ready)
    ? Result.succeed(decision) : Result.fail(decision)

const readyClick = (decision: ClickDecision) =>
  Predicate.isTagged(decision, ClickResultKind.enums.Ready)
    ? Result.succeed(decision) : Result.fail(decision)

/** A trial uses the same successor ID and item zero as an appended act. */
const readyEnd = (entries: ReadonlyArray<GameEntry>, opening: DeviceId) =>
  Result.gen(function* () {
    const game = yield* Result.mapError(foldLedger(entries), ledgerRefusal)
    const id = yield* nextId(game.head, opening)
    const state = yield* appendState(replay(game))
    return { state, identity: firstItem(id) }
  })

const ledgerRefusal = (refusals: LedgerDoesNotFold["refusals"]) =>
  new LedgerDoesNotFold({ refusals })

const firstItem = (id: EntryId): EventIdentity =>
  ({ ref: { entry: id, version: id, item: 0 }, versions: [id] })

/** The last row carries the first refusal if replay stopped anywhere. */
const appendState = (played: Replay): EndState =>
  Match.valueTags(played, {
    [ReplayResult.enums.SetupRefused]: ({ refusal: { setup, version } }) =>
      Result.fail(new RecordAfterSetupRefused({ setup, version })),
    [ReplayResult.enums.Replayed]: ({ initial, rows }) =>
      Option.match(Arr.last(rows), {
        onNone: () => Result.succeed(initial),
        onSome: stateAfterLast,
      }),
  })

const stateAfterLast = (row: Row): EndState =>
  Match.valueTags(row, {
    [ReplayOutcome.enums.Applied]: ({ after }) => Result.succeed(after),
    [ReplayOutcome.enums.Refused]: ({ event }) =>
      Result.fail(new RecordAfterError({ refused: event })),
    [ReplayOutcome.enums.AfterError]: ({ refused }) =>
      Result.fail(new RecordAfterError({ refused })),
  })

const recordAtEnd = (
  entries: ReadonlyArray<GameEntry>, opening: DeviceId,
  events: Arr.NonEmptyReadonlyArray<EffectiveEvent<GameEvent>>,
) => decideRecord(entries, opening, {
  place: { _tag: RecordPlace.enums.End },
  events: Arr.map(events, ({ event }) => event),
})
