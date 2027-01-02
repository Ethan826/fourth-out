import { Array as Arr, String } from "effect"
import { RecordPlace } from "../../src/domain/decisions.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { GameId, type GameSetup } from "../../src/domain/game.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { Counter, DeviceId, EntryKind } from "../../src/domain/ledger.ts"
import { ScorerIntentKind, type ScorerIntent } from "../../src/domain/scorer-intent.ts"

export type RequestKind = "start" | "act" | "receive-new" | "receive-more"
export type Entries = Arr.NonEmptyReadonlyArray<GameEntry>

export const crashGame = GameId.make("fixture-game")
export const openingDevice = DeviceId.make("A")
export const firstRequest = 3
export const streamLength = 16
const retryActDevice = DeviceId.make("retried")
const retryStartDevice = DeviceId.make("retried-start")

/** Names the fresh entry a retry can publish under its original game ID. */
export const retryDeviceFor = (kind: RequestKind) =>
  kind === "start" ? retryStartDevice : retryActDevice

export const actDevice = (number: number) => DeviceId.make(`act-${number.toString()}`)
export const startDevice = (number: number) => DeviceId.make(`start-${number.toString()}`)
export const startGameId = (number: number) => GameId.make(
  `${number.toString().padStart(8, "0")}-crash`,
)
export const crashName = (game: GameId) =>
  `det-bal-${game.replaceAll("-", "").slice(0, 8)}.jsonl`

export const targetGame = (kind: RequestKind, number: number) =>
  kind === "start" ? startGameId(number) : crashGame

export const isCreation = (kind: RequestKind) =>
  kind === "start" || kind === "receive-new"

export const requestLine = (kind: RequestKind, number: number) =>
  `request ${kind} ${number.toString()} ${requestIdentifier(kind, number)}`

export const retryLine = (kind: RequestKind, number: number, earlier: string) => {
  const fresh = hasRequestIdentifier(kind) ? retryDeviceFor(kind) : "-"
  return `retry ${kind} ${number.toString()} earlier ${earlier} fresh ${fresh}`
}

export const answerLine = (count: number) => `answered ${count.toString()}`

export const requestDevice = (kind: RequestKind, number: number) =>
  kind === "start" ? startDevice(number) : actDevice(number)

/** Starts and acts allocate entry IDs. Receipts carry their existing entries. */
export const hasRequestIdentifier = (kind: RequestKind) =>
  kind === "start" || kind === "act"

const requestIdentifier = (kind: RequestKind, number: number) =>
  hasRequestIdentifier(kind) ? requestDevice(kind, number) : "-"

export const opening = (
  setup: GameSetup, game = crashGame, device = openingDevice,
): GameEntry => ({
  id: { counter: Counter.make(1), device },
  parents: Arr.empty(),
  act: { _tag: EntryKind.enums.Setup, setup, game },
})

export const actIntent = (number: number): ScorerIntent => ({
  _tag: ScorerIntentKind.enums.Record,
  record: { place: { _tag: RecordPlace.enums.End }, events: [eventFor(number)] },
})

// The expected entries are built from their fields. The proposal and commit
// implementations are used only by the child producing the observed answers.
export const history = (setup: GameSetup, last: number): Entries => {
  const entries = Arr.range(1, last).map((number) => {
    const parent = number === 1
      ? { counter: Counter.make(1), device: openingDevice }
      : { counter: Counter.make(number), device: actDevice(number - 1) }
    return appendEntry(parent, actDevice(number), number)
  })
  return [opening(setup), ...entries]
}

export const expectedEntries = (
  setup: GameSetup, kind: RequestKind, number: number,
): Entries => kind === "start"
  ? [opening(setup, startGameId(number), startDevice(number))]
  : history(setup, number)

export const appendEntry = (
  parent: GameEntry["id"], device: DeviceId, number: number,
): GameEntry => ({
  id: { counter: Counter.make(parent.counter + 1), device },
  parents: [parent],
  act: { _tag: EntryKind.enums.Record, anchor: parent, events: [eventFor(number)] },
})

const eventFor = (number: number): GameEvent => ({
  _tag: GameEventKind.enums.Comment,
  text: number === 1 ? gameSizedComment : `Scorer observation ${number.toString()} around the café`,
})

// The first act brings the history to about 130 KB, as in a long real game.
// A new game's file stays small because it holds only the setup.
const gameSizedComment = String.repeat("game note ", 13_000)
