import { HashMap } from "effect"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { Fork } from "../../src/features/fold.ts"
import { LedgersDoNotJoin } from "../../src/features/receive.ts"
import { fileName } from "../runtime/fixtures.ts"
import { firstEntry, folded, gameId, nextEntry, otherEntry, root, textOf } from "./fixtures.ts"

export const receivedName = fileName("det-bal-fixtureg.jsonl")
export const firstText = textOf(root, firstEntry)
export const nextText = textOf(root, firstEntry, nextEntry)
export const forkText = textOf(root, otherEntry)
export const crlf = (text: string) => text.replaceAll("\n", "\r\n")

export const receipt = (added: number, ...entries: ReadonlyArray<GameEntry>) =>
  ({ _tag: SavedKind.enums.GameReceived, game: folded(...entries), added })

export const heldImage = (
  name: typeof receivedName, text: string, ...entries: ReadonlyArray<GameEntry>
) => HashMap.make([gameId, { name, text, game: folded(...entries) }])

export const forkRefusal = new LedgersDoNotJoin({
  refusals: [new Fork({ parent: root.id, children: [firstEntry.id, otherEntry.id] })],
})
