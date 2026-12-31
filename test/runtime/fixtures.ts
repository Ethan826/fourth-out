import { Effect, Layer } from "effect"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { GameFileName, GameFiles } from "../../src/domain/game-files.ts"
import { diskGameFilesLayer } from "../../src/runtime/disk-game-files.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"
import type { SecureBytes } from "../../src/runtime/identifiers.ts"

export const fileName = (text: string): GameFileName => GameFileName.make(text)

export const gameName = fileName("game.jsonl")
export const fixedBytes: SecureBytes = (count) => Effect.succeed(new Uint8Array(count))
export const temporaryName = ".fourth-out-00000000000000000000000000000000.tmp"

export const diskLayer = (folder: string) => diskGameFilesLayer.pipe(Layer.provide(folderLockLayer(folder)))

export const withFolder = <A, E>(use: (folder: string) => Effect.Effect<A, E>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => mkdtempSync(`${tmpdir()}/fourth-out-r01-`)),
    use,
    (folder) => Effect.sync(() => { rmSync(folder, { recursive: true, force: true }) }),
  )

export const inStore = <A, E>(folder: string, run: Effect.Effect<A, E, GameFiles>) =>
  run.pipe(Effect.provide(diskLayer(folder)))
