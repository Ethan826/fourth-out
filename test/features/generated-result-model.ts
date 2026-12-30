import { expect } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Result } from "effect"
import type { BatterMove } from "../../src/domain/batter-move.ts"
import type { EffectiveEvent, EventRef } from "../../src/domain/effective.ts"
import { GameEventKind, type BatterPlay, type GameEvent } from "../../src/domain/events.ts"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind, RetractionCause, type DeviceId, type EntryId } from "../../src/domain/ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import { RecordAfterError, type Decided } from "../../src/features/decide.ts"
import { modelGame, sameId, type GameModel } from "../support/decision-model.ts"
import { success } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"

export type Ledger = Game["entries"]
export interface Trial {
  readonly attempt: Result.Result<Decided, unknown>
  readonly expected: Result.Result<Decided, unknown>
  readonly covered: string
}
export interface MatchResult {
  readonly play: EffectiveEvent<typeof BatterPlay.Type>
  readonly before: GameModel["state"]
  readonly after: GameModel["state"]
  readonly preceding: ReadonlyArray<EffectiveEvent<GameEvent>>
  readonly following: ReadonlyArray<EffectiveEvent<GameEvent>>
}

export const eventKind = GameEventKind.enums
export const resultKind = BatterResult.enums
export const kind = EntryKind.enums
export const applied = Predicate.isTagged(ReplayOutcome.enums.Applied)
const menuResults: ReadonlyArray<BatterResult> = [
  resultKind.Strikeout, resultKind.Walk, resultKind.IntentionalWalk, resultKind.HitByPitch,
]

export const matchesLatest = ({ game, played }: GameModel): MatchResult | undefined => {
  const playIndex = Option.getOrElse(Arr.findLastIndex(game.events,
    ({ event }) => !Predicate.isTagged(event, eventKind.Comment)), () => -1)
  const play = game.events[playIndex]
  const row = played.rows[playIndex]
  if (!play || !applied(row) || !Predicate.isTagged(play.event, eventKind.BatterPlay) ||
    !menuResults.includes(play.event.result)) return undefined
  const sameAct = ({ ref: each }: EffectiveEvent<GameEvent>) => sameId(each.entry, play.ref.entry)
  const preceding = game.events.slice(0, playIndex).filter(sameAct)
  if (preceding.some(({ event }) =>
    Predicate.isTagged(event, eventKind.BatterPlay) &&
    event.result !== resultKind.FoulFlyError)) return undefined
  return {
    play: { ...play, event: play.event }, before: row.before, after: row.after,
    preceding, following: game.events.slice(playIndex + 1).filter(sameAct),
  }
}

export const envelope = (game: Game, device: DeviceId) =>
  ({ id: ref(`${String(game.head.counter + 1)}@${device}`), parents: [game.head] })

export const record = (
  { game }: GameModel, device: DeviceId, first: GameEvent, ...rest: ReadonlyArray<GameEvent>
): GameEntry => ({
  ...envelope(game, device),
  act: { _tag: kind.Record, anchor: game.events.at(-1)?.ref.entry ?? game.setup.entry, events: [first, ...rest] },
})

export const correct = (
  { game }: GameModel, device: DeviceId, target: EntryId, first: GameEvent,
  ...rest: ReadonlyArray<GameEvent>
): GameEntry => ({
  ...envelope(game, device),
  act: { _tag: kind.Correct, target, replacement: { _tag: kind.Record, events: [first, ...rest] } },
})

export const remove = (
  { game }: GameModel, device: DeviceId, target: EntryId,
  cause: RetractionCause = RetractionCause.enums.Scorer,
): GameEntry => ({ ...envelope(game, device), act: { _tag: kind.Retract, target, cause } })

export const proposal = (entries: Ledger, entry: GameEntry): Result.Result<Decided, unknown> => {
  const model = success(modelGame([...entries, entry]))
  const own = model.played.rows.find((row) => sameId(row.event.version, entry.id) && !applied(row))
  if (Predicate.isTagged(own, ReplayOutcome.enums.Refused)) return Result.fail(own.inconsistency)
  if (Predicate.isTagged(own, ReplayOutcome.enums.AfterError)) return Result.fail(new RecordAfterError({ refused: own.refused }))
  return Result.succeed({ entry, replay: { ...model.played, divergences: [] } })
}

const tracked = [
  eventKind.Pitch, eventKind.PickoffThrow, eventKind.RunnerPlay, eventKind.ObservedCount,
] as const
const refKey = ({ entry, version, item }: EventRef) =>
  JSON.stringify([entry.counter, entry.device, version.counter, version.device, item])
const assigned = ({ game, played }: GameModel) => game.events.flatMap(({ event, ref: each }, index) => {
  const row = played.rows[index]
  const trackedKind = tracked.find((tag) => Predicate.isTagged(event, tag))
  if (!applied(row) || !trackedKind) return []
  return [{ event: each, kind: trackedKind, to: row.before.plateAppearance.batter }]
})

export const rememberedMoves = () => {
  const last = new Map<string, BatterMove["to"]>()
  return (previous: GameModel, next: GameModel) => {
    const immediate = new Set(assigned(previous).map(({ event }) => refKey(event)))
    let older = 0
    const moves: Array<BatterMove> = []
    for (const row of assigned(next)) {
      const key = refKey(row.event)
      const from = last.get(key)
      if (from !== undefined && from !== row.to) {
        moves.push({ ...row, from })
        if (!immediate.has(key)) older += 1
      }
      last.set(key, row.to)
    }
    return { moves, older }
  }
}

export const expectEvents = (next: Game, expected: Decided) => {
  const model = success(modelGame(next.entries))
  expect(next.events).toEqual(model.game.events)
  expect(expected.replay).toEqual(model.played)
}

