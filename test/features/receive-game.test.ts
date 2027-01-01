import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { GameFileName } from "../../src/domain/game-files.ts"
import { GameId, Team, TeamId } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { ReceiveAction, SavedKind, type OpenGame } from "../../src/domain/saved-game.ts"
import { decideCorrect } from "../../src/features/decide.ts"
import { foldLedger, Fork, MissingParent } from "../../src/features/fold.ts"
import { decideReceive } from "../../src/features/receive-game.ts"
import {
  DifferentGames, LedgersDoNotJoin, LocalDoesNotFold, ReceivedDoesNotFold,
} from "../../src/features/receive.ts"
import { root } from "../support/batter-moves.ts"
import { B, opened, success } from "../support/decisions.ts"
import { fixtureGame } from "../support/ledger.ts"
import { ball } from "../support/plays.ts"
import { written } from "./propose-fixtures.ts"

const first = written("2@B", "1@A", "1@A", ball)
const sibling = written("2@C", "1@A", "1@A", ball)
const broken = { ...first, parents: [] }
const before = success(foldLedger([root]))
const after = success(foldLedger([root, first]))
const local: OpenGame = { name: GameFileName.make("my-game.jsonl"), text: "original spelling", game: before }
const progressed = { ...local, game: after }
const parentRefusal = new MissingParent({ entry: first.id })

it("plans creation from the corrected setup and counts folded entries", () => {
  const home = Team.enums.HomeTeam
  const original = before.setup.setup
  const corrected = success(decideCorrect([root], B, root.id, {
    _tag: EntryKind.enums.Setup,
    setup: { ...original, teams: {
      ...original.teams, [home]: { ...original.teams[home], id: TeamId.make("OAK") },
    } },
  })).entry
  expect(decideReceive(Option.none(), [corrected, root, root])).toEqual(Result.succeed({
    answer: { _tag: SavedKind.enums.GameReceived, game: success(foldLedger([root, corrected])), added: 2 },
    write: { _tag: ReceiveAction.enums.Create, name: GameFileName.make("det-oak-fixtureg.jsonl") },
  }))
})

it("plans replacement or comparison from folded entry counts", () => {
  expect(decideReceive(Option.some(local), [root, first, root])).toEqual(Result.succeed({
    answer: { _tag: SavedKind.enums.GameReceived, game: after, added: 1 },
    write: { _tag: ReceiveAction.enums.Replace, opened: local },
  }))
  for (const copy of [[root], [first, root, first]]) {
    expect(decideReceive(Option.some(progressed), copy)).toEqual(Result.succeed({
      answer: { _tag: SavedKind.enums.GameReceived, game: after, added: 0 },
      write: { _tag: ReceiveAction.enums.Compare, opened: progressed },
    }))
  }
})

it("preserves all four receive refusals in their original form", () => {
  const other = GameId.make("other-game")
  const otherRoot = opened(other).entry
  const malformed = { ...local, game: { ...before, entries: [root, broken] as const } }
  expect(decideReceive(Option.some(malformed), [root, broken])).toEqual(
    Result.fail(new ReceivedDoesNotFold({ refusals: [parentRefusal] })),
  )
  expect(decideReceive(Option.some(malformed), [root])).toEqual(
    Result.fail(new LocalDoesNotFold({ refusals: [parentRefusal] })),
  )
  expect(decideReceive(Option.some(local), [otherRoot])).toEqual(
    Result.fail(new DifferentGames({ local: fixtureGame, received: other })),
  )
  expect(decideReceive(Option.some(progressed), [root, sibling])).toEqual(
    Result.fail(new LedgersDoNotJoin({ refusals: [
      new Fork({ parent: root.id, children: [first.id, sibling.id] }),
    ] })),
  )
})
