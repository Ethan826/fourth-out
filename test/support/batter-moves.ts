import type { BatterMove, TrackedBatterEvent } from "../../src/domain/batter-move.ts"
import { GameEventKind, type EncodedGameEvent } from "../../src/domain/events.ts"
import { decodeGameEntry, type GameEntry } from "../../src/domain/game-ledger.ts"
import { PlayerId } from "../../src/domain/players.ts"
import { decideCorrect, decideRecord, decideRetract } from "../../src/features/decide.ts"
import { A, end, opened, replacement, success } from "./decisions.ts"
import { recordEntry } from "./encoded.ts"
import { decoded } from "./issues.ts"
import { ref } from "./ledger.ts"
import { eventRef } from "./step.ts"

export const kinds = GameEventKind.enums
export const raw = (entry: unknown) => decoded(decodeGameEntry(entry))
export const root = opened().entry

export const move = (
  event: string, from: string, to: string, kind: TrackedBatterEvent = kinds.Pitch,
): BatterMove => ({ event: eventRef(event), from: PlayerId.make(from), to: PlayerId.make(to), kind })

export const record = (
  ledger: ReadonlyArray<GameEntry>, first: EncodedGameEvent,
  ...rest: ReadonlyArray<EncodedGameEvent>
) => success(decideRecord(ledger, A, { place: end, ...replacement(first, ...rest) }))

export const correct = (
  ledger: ReadonlyArray<GameEntry>, named: string, first: EncodedGameEvent,
  ...rest: ReadonlyArray<EncodedGameEvent>
) => success(decideCorrect(ledger, A, ref(named), replacement(first, ...rest)))

export const retract = (ledger: ReadonlyArray<GameEntry>, named: string) =>
  success(decideRetract(ledger, A, ref(named)))

export const historyOf = (...events: ReadonlyArray<EncodedGameEvent>) =>
  [root, ...events.map((event, index) => {
    const parent = `${String(index + 1)}@A`
    return raw(recordEntry(`${String(index + 2)}@A`, parent, parent, event))
  })] as const

export const countedEntries = (entries: ReadonlyArray<GameEntry>) => {
  let reads = 0
  return {
    reads: () => reads,
    [Symbol.iterator]: () => {
      reads += 1
      return entries[Symbol.iterator]()
    },
  }
}
