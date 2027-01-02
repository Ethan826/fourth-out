import { assert, expect } from "@effect/vitest"
import { Effect, Result } from "effect"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { Buffer } from "node:buffer"
import { TextEncoder } from "node:util"
import { GameFiles } from "../../src/domain/game-files.ts"
import type { GameId } from "../../src/domain/game.ts"
import { GameNotFound } from "../../src/domain/game-store-refusals.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { withGames } from "../../src/program/with-games.ts"
import { inStore, withFolder } from "../runtime/fixtures.ts"
import { buildProgram, folded, startSetup, textOf } from "./fixtures.ts"
import {
  actDevice, crashGame, crashName, expectedEntries, firstRequest, history, isCreation,
  targetGame, type Entries, type RequestKind,
} from "./crash-requests.ts"

const lockName = ".fourth-out.lock"
const temporaryPattern = /^\.fourth-out-[0-9a-f]{32}\.tmp(?![\s\S])/u
const encoder = new TextEncoder()

export const bytesOf = (text: string) => encoder.encode(text)

const readBytes = (folder: string, name: string) =>
  new Uint8Array(readFileSync(`${folder}/${name}`))

export interface Image {
  readonly game: GameId
  readonly name: string
  readonly entries: Entries
  readonly text: string
}

export const image = (game: GameId, entries: Entries): Image =>
  ({ game, name: crashName(game), entries, text: textOf(...entries) })

export const requestImage = (kind: RequestKind, number: number) =>
  image(targetGame(kind, number), expectedEntries(startSetup, kind, number))

export const localImage = (last: number) => image(crashGame, history(startSetup, last))

export const seed = (folder: string, kind: RequestKind, last: number): ReadonlyArray<Image> => {
  if (isCreation(kind)) return []
  const before = localImage(last)
  writeFileSync(`${folder}/${before.name}`, before.text)
  return [before]
}

export const diskProgram = Effect.gen(function* () {
  const store = yield* GameFiles
  return yield* buildProgram(store, RandomIds.of({
    game: Effect.succeed(crashGame),
    act: Effect.succeed(actDevice(firstRequest)),
  }))
})

export const openDisk = <A, E>(use: (folder: string) => Effect.Effect<A, E, GameFiles>) =>
  withFolder((folder) => inStore(folder, use(folder)))

export const snapshot = (folder: string) => {
  const files = new Map<string, Uint8Array>()
  const temporary = new Map<string, Uint8Array>()
  for (const name of [...readdirSync(folder)].sort()) {
    if (name !== lockName) {
      const group = temporaryPattern.test(name) ? temporary : files
      group.set(name, readBytes(folder, name))
    }
  }
  return { files, temporary }
}

type DiskImage = ReturnType<typeof snapshot>

/** Checks every filename and byte without dumping a game-sized file on failure. */
export const expectFileBytes = (
  actual: ReadonlyMap<string, Uint8Array>, expected: ReadonlyMap<string, Uint8Array>,
) => {
  expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort())
  for (const [name, bytes] of expected) {
    const found = actual.get(name)
    assert(found !== undefined, name)
    expectSameBytes(found, bytes, name)
  }
}

/** Checks both published and temporary files at the observed point in a save. */
export const expectDiskBytes = (actual: DiskImage, expected: DiskImage) => {
  expectFileBytes(actual.files, expected.files)
  expectFileBytes(actual.temporary, expected.temporary)
}

/** Compares bytes with a short diagnostic even for a long game. */
export const expectSameBytes = (
  actual: Uint8Array, expected: Uint8Array, label: string,
) => {
  expect(Buffer.compare(actual, expected), label).toBe(0)
}

export const expectedFiles = (images: ReadonlyArray<Image>) =>
  new Map(images.map(({ name, text }) => [name, bytesOf(text)]))

export const put = (images: ReadonlyArray<Image>, next: Image) =>
  [...images.filter(({ name }) => name !== next.name), next]

const wholeFiles = (actual: ReadonlyMap<string, Uint8Array>, images: ReadonlyArray<Image>) =>
  actual.size === images.length && images.every(({ name, text }) => {
    const found = actual.get(name)
    return found !== undefined && Buffer.compare(found, bytesOf(text)) === 0
  })

// Find the exact published prefix. A setup or an act cannot count as saved
// on the strength of an entry count or of a partial match with the next file.
export const publication = (
  files: ReadonlyMap<string, Uint8Array>, base: ReadonlyArray<Image>,
  requests: ReadonlyArray<Image>, answered: number,
) => {
  let images = base
  for (let count = 0; count <= requests.length; count += 1) {
    if (wholeFiles(files, images)) {
      return {
        count, images, whole: [],
        missingAnsweredRequests: requests.slice(count, answered).map(({ name }, index) =>
          ({ name, request: count + index + 1 })),
      }
    }
    const next = requests[count]
    if (next !== undefined) images = put(images, next)
  }
  return {
    count: -1, images: base, whole: ["disk files match no whole request prefix"],
    missingAnsweredRequests: [],
  }
}

export const expectRecovered = (
  folder: string, images: ReadonlyArray<Image>, target: GameId,
) => withGames(folder, (program) => Effect.gen(function* () {
  const expected = [...images].sort((left, right) => left.name.localeCompare(right.name))
  expect(yield* program.listGames).toEqual(expected.map(({ name, entries }) =>
    ({ name, result: Result.succeed(folded(...entries)) })))
  for (const { game, name, text, entries } of images) {
    expect(yield* program.openGame(game).pipe(Effect.map(({ entries: actual }) => actual)))
      .toEqual(entries)
    expectSameBytes(bytesOf(yield* program.handoffFile(game)), bytesOf(text), name)
  }
  if (!images.some(({ game }) => game === target)) {
    expect(yield* Effect.result(program.openGame(target)))
      .toEqual(Result.fail(new GameNotFound({ files: [] })))
  }
  expectDiskBytes(snapshot(folder), { files: expectedFiles(images), temporary: new Map() })
  assert(existsSync(`${folder}/${lockName}`))
}))
