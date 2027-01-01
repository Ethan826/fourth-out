import { Array as Arr, Option, Result } from "effect"
import type { Game, GameEntry } from "../domain/game-ledger.ts"
import {
  ReceiveAction, SavedKind, type OpenGame, type ReceivePlan,
} from "../domain/saved-game.ts"
import { receive, type ReceiveRefusal } from "./receive.ts"
import { gameFileName } from "./save-game.ts"

/** Join a handoff and choose how to confirm its folded entries on disk. */
export const decideReceive = (
  local: Option.Option<OpenGame>, entries: ReadonlyArray<GameEntry>,
): Result.Result<ReceivePlan, ReceiveRefusal> => {
  const existing = Option.match(local, {
    onNone: Arr.empty<GameEntry>,
    onSome: ({ game }) => game.entries,
  })
  return Result.map(receive(existing, entries), (game) => Option.match(local, {
    onNone: () => createReceived(game),
    onSome: (opened) => updateReceived(opened, game),
  }))
}

const createReceived = (game: Game): ReceivePlan => ({
  answer: received(game, Arr.length(game.entries)),
  write: {
    _tag: ReceiveAction.enums.Create,
    name: gameFileName(game.setup.game, game.setup.setup),
  },
})

const updateReceived = (opened: OpenGame, game: Game): ReceivePlan => {
  const added = Arr.length(game.entries) - Arr.length(opened.game.entries)
  const _tag = added > 0
    ? ReceiveAction.enums.Replace : ReceiveAction.enums.Compare
  return { answer: received(game, added), write: { _tag, opened } }
}

const received = (game: Game, added: number) =>
  ({ _tag: SavedKind.enums.GameReceived, game, added })
