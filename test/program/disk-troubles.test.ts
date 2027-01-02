import { assert, expect, it } from "@effect/vitest"
import { Effect, HashMap, Ref, Result } from "effect"
import { unlinkSync, writeFileSync } from "node:fs"
import { GameId } from "../../src/domain/game.ts"
import { GameNameTaken, GameNotFound, SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { fileName } from "../runtime/fixtures.ts"
import { expectActProposal, folded, startSetup, textOf } from "./fixtures.ts"
import {
  bytesOf, diskProgram, expectDiskBytes, expectedFiles, image, localImage, openDisk,
  requestImage, snapshot,
} from "./crash-images.ts"
import {
  actDevice, actIntent, crashGame, firstRequest, opening,
} from "./crash-requests.ts"
import { crlf, receipt } from "./receive-fixtures.ts"

const heldImage = localImage(firstRequest - 1)
const next = requestImage("act", firstRequest)
const intent = actIntent(firstRequest)
const pendingEntry = next.entries.at(-1)
assert(pendingEntry !== undefined)

const diskImage = (files: ReturnType<typeof expectedFiles>) =>
  ({ files, temporary: new Map() })

it.live("reports a removed open game, closes it and lets a start create it again", () =>
  openDisk((folder) => Effect.gen(function* () {
    const path = `${folder}/${heldImage.name}`
    writeFileSync(path, heldImage.text)
    const { program, held } = yield* diskProgram
    expect(yield* program.openGame(crashGame)).toEqual(folded(...heldImage.entries))
    expectDiskBytes(snapshot(folder), diskImage(expectedFiles([heldImage])))
    unlinkSync(path)
    const missing = diskImage(new Map<string, Uint8Array>())
    expectDiskBytes(snapshot(folder), missing)
    const proposal = yield* program.proposeAct(crashGame, intent, [])
    const entry = expectActProposal(proposal, pendingEntry, ...heldImage.entries)
    expect(yield* Effect.result(program.commitAct(crashGame, intent, entry)))
      .toEqual(Result.fail(new SaveUnclear()))
    expectDiskBytes(snapshot(folder), missing)
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(yield* Effect.result(program.openGame(crashGame)))
      .toEqual(Result.fail(new GameNotFound({ files: [] })))
    const created = image(crashGame, [opening(startSetup, crashGame, actDevice(firstRequest))])
    expect(yield* program.startGame(crashGame, startSetup))
      .toEqual({ _tag: SavedKind.enums.GameStarted, game: folded(...created.entries) })
    expectDiskBytes(snapshot(folder), diskImage(expectedFiles([created])))
  })),
)

it.live("retries a receipt against the restored older copy in the same Program", () =>
  openDisk((folder) => Effect.gen(function* () {
    const path = `${folder}/${heldImage.name}`
    writeFileSync(path, heldImage.text)
    const { program, held } = yield* diskProgram
    expect(yield* program.openGame(crashGame)).toEqual(folded(...heldImage.entries))
    expectDiskBytes(snapshot(folder), diskImage(expectedFiles([heldImage])))
    const older = localImage(1)
    const olderText = crlf(older.text)
    writeFileSync(path, olderText)
    const restored = diskImage(new Map([[older.name, bytesOf(olderText)]]))
    expectDiskBytes(snapshot(folder), restored)
    const incoming = crlf(next.text)
    expect(yield* Effect.result(program.receiveGame(incoming)))
      .toEqual(Result.fail(new SaveUnclear()))
    expectDiskBytes(snapshot(folder), restored)
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(yield* program.receiveGame(incoming)).toEqual(receipt(2, ...next.entries))
    expectDiskBytes(snapshot(folder), diskImage(expectedFiles([next])))
  })),
)

it.live("refuses a taken game name and preserves the occupant's exact bytes", () =>
  openDisk((folder) => Effect.gen(function* () {
    const occupant = crlf(textOf(opening(startSetup, GameId.make("occupant"))))
    writeFileSync(`${folder}/${heldImage.name}`, occupant)
    const { program, held } = yield* diskProgram
    const before = diskImage(new Map([[heldImage.name, bytesOf(occupant)]]))
    expectDiskBytes(snapshot(folder), before)
    expect(yield* Effect.result(program.startGame(crashGame, startSetup)))
      .toEqual(Result.fail(new GameNameTaken({ name: fileName(heldImage.name) })))
    expectDiskBytes(snapshot(folder), before)
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
  })),
)
