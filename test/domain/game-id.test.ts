import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import type { GameId } from "../../src/domain/game.ts"
import {
  decodeGameEntry, encodeGameEntry,
} from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { success } from "../support/decisions.ts"
import { setupEntry } from "../support/encoded.ts"
import { setupOf } from "../support/step.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const root = setupEntry("1@A", boxFourSetup, "game-123")
const setup = { _tag: EntryKind.enums.Setup, setup: boxFourSetup }

it("round-trips the setup act with the exact game identifier", () => {
  const decoded = success(decodeGameEntry(root))
  expect(decoded.act).toEqual({
    ...setup, setup: setupOf(boxFourSetup), game: "game-123",
  })
  expect(encodeGameEntry(decoded)).toEqual(Result.succeed(root))
})

it("refuses a setup act with no game identifier", () => {
  expect(Result.isFailure(decodeGameEntry({ ...root, act: setup }))).toBe(true)
})

it("refuses a setup act with an empty game identifier", () => {
  const act = { ...setup, game: "" }
  expect(Result.isFailure(decodeGameEntry({ ...root, act }))).toBe(true)
})

it("refuses a game identifier on replacement setup content", () => {
  const act = {
    _tag: EntryKind.enums.Correct,
    target: root.id,
    replacement: { ...setup, game: "game-123" },
  }
  const correction = {
    id: { ...root.id, counter: 2 }, parents: [root.id], act,
  }
  expect(Result.isSuccess(decodeGameEntry({
    ...correction, act: { ...act, replacement: setup },
  }))).toBe(true)
  expect(Result.isFailure(decodeGameEntry(correction))).toBe(true)
})

it("requires a branded identifier at compile time", () => {
  const plainStringFits: string extends GameId ? true : false = false
  expect(plainStringFits).toBe(false)
})
