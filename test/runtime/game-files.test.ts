import { describe, expect, it } from "@effect/vitest"
import { Effect, Result, Schema, String } from "effect"
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs"
import {
  GameFileChanged, GameFileExists, GameFileMissing, GameFileNotPlain, GameFileNotText, GameTextNotUnicode,
  type GameFileCreateError, type GameFileReplaceError,
} from "../../src/domain/game-file-errors.ts"
import { GameFileName, GameFiles } from "../../src/domain/game-files.ts"
import { memoryGameFilesLayer } from "../../src/runtime/memory-game-files.ts"
import { fileName, gameName, inStore, withFolder } from "./fixtures.ts"

it.effect("lists only visible plain .jsonl names in code-unit order", () => withFolder((folder) => {
  for (const name of ["b.jsonl", "a.jsonl", "C.jsonl", ".hidden.jsonl", "notes.txt"]) {
    writeFileSync(`${folder}/${name}`, name)
  }
  mkdirSync(`${folder}/d.jsonl`, { recursive: true })
  symlinkSync("a.jsonl", `${folder}/e.jsonl`)
  return inStore(folder, Effect.gen(function* () {
    const files = yield* GameFiles
    expect(yield* files.list).toEqual(["C.jsonl", "a.jsonl", "b.jsonl"])
  }))
}))

it.each(["../a.jsonl", "a/b.jsonl", ".a.jsonl", ".jsonl", String.empty, "a\0.jsonl", "a.jsonl\n", "\ud800.jsonl"])(
  "refuses invalid game filename %j",
  (name) => { expect(Result.isFailure(Schema.decodeUnknownResult(GameFileName)(name))).toBe(true) },
)

it.effect("does not follow links or publish over nonplain entries", () => withFolder((folder) => {
  const linked = fileName("linked.jsonl")
  const broken = fileName("dangling.jsonl")
  const directory = fileName("directory.jsonl")
  const target = `${folder}/target.txt`
  writeFileSync(target, "outside")
  mkdirSync(`${folder}/${directory}`, { recursive: true })
  writeFileSync(`${folder}/${directory}/keep.txt`, "inside")
  symlinkSync("target.txt", `${folder}/${linked}`)
  symlinkSync("nowhere.txt", `${folder}/${broken}`)
  return inStore(folder, Effect.gen(function* () {
    const files = yield* GameFiles
    for (const name of [linked, broken, directory]) {
      expect(yield* Effect.result(files.read(name))).toEqual(Result.fail(new GameFileNotPlain({ name })))
      expect(yield* Effect.result(files.replace(name, "outside", "unsafe"))).toEqual(
        Result.fail(new GameFileNotPlain({ name })),
      )
      expect(yield* Effect.result(files.create(name, "unsafe"))).toEqual(Result.fail(new GameFileExists({ name })))
    }
    expect(yield* Effect.result(files.read(gameName))).toEqual(Result.fail(new GameFileMissing({ name: gameName })))
    expect(yield* Effect.result(files.replace(gameName, "outside", "unsafe"))).toEqual(
      Result.fail(new GameFileChanged({ name: gameName })),
    )
    expect(readlinkSync(`${folder}/${linked}`)).toBe("target.txt")
    expect(readlinkSync(`${folder}/${broken}`)).toBe("nowhere.txt")
    expect(existsSync(`${folder}/nowhere.txt`)).toBe(false)
    expect(readFileSync(target, "utf8")).toBe("outside")
    expect(lstatSync(`${folder}/${directory}`).isDirectory()).toBe(true)
    expect(readFileSync(`${folder}/${directory}/keep.txt`, "utf8")).toBe("inside")
    expect(existsSync(`${folder}/${gameName}`)).toBe(false)
  }))
}))

it.effect("rejects broken UTF-8 and keeps and compares a byte-order mark", () => withFolder((folder) => {
  const malformed = fileName("malformed.jsonl")
  const malformedBytes = Uint8Array.of(0xc0, 0xaf)
  const markedBytes = Uint8Array.of(0xef, 0xbb, 0xbf, 0x61)
  writeFileSync(`${folder}/${malformed}`, malformedBytes)
  writeFileSync(`${folder}/${gameName}`, markedBytes)
  return inStore(folder, Effect.gen(function* () {
    const files = yield* GameFiles
    expect(yield* Effect.result(files.read(malformed))).toEqual(Result.fail(new GameFileNotText({ name: malformed })))
    expect(yield* Effect.result(files.replace(malformed, "\ufffd\ufffd", "new"))).toEqual(
      Result.fail(new GameFileChanged({ name: malformed })),
    )
    expect(yield* files.read(gameName)).toBe("\ufeffa")
    expect(yield* Effect.result(files.replace(gameName, "a", "new"))).toEqual(
      Result.fail(new GameFileChanged({ name: gameName })),
    )
    expect(Array.from(readFileSync(`${folder}/${malformed}`))).toEqual([0xc0, 0xaf])
    expect(Array.from(readFileSync(`${folder}/${gameName}`))).toEqual([0xef, 0xbb, 0xbf, 0x61])
  }))
}))

describe("shared disk and memory contract", () => {
  it.effect("publishes and refuses the same cases in memory", () =>
    sharedCases().pipe(Effect.provide(memoryGameFilesLayer)),
  )

  it.effect("publishes and refuses the same cases on disk, preserving the exact bytes after every save", () =>
    withFolder((folder) => inStore(folder, sharedCases((expected) => {
      const path = `${folder}/${gameName}`
      if (expected === undefined) {
        expect(existsSync(path)).toBe(false)
      } else {
        expect(Array.from(readFileSync(path))).toEqual(expected)
      }
    }))),
  )
})

it.effect("uses the disk's name identity and keeps exact name identity in memory", () => withFolder((folder) => {
  const capitalized = fileName("Det.jsonl")
  const lower = fileName("det.jsonl")
  return Effect.gen(function* () {
    yield* inStore(folder, Effect.gen(function* () {
      const files = yield* GameFiles
      yield* files.create(capitalized, "one")
      // A Mac's disk takes the two names for one file, and Linux keeps two.
      const oneFile = existsSync(`${folder}/${lower}`)
      const second = yield* Effect.result(files.create(lower, "two"))
      expect(second).toEqual(oneFile ? Result.fail(new GameFileExists({ name: lower })) : Result.succeed(undefined))
      expect(yield* files.read(capitalized)).toBe("one")
      expect(yield* files.read(lower)).toBe(oneFile ? "one" : "two")
    }))
    yield* Effect.gen(function* () {
      const files = yield* GameFiles
      yield* files.create(capitalized, "one")
      yield* files.create(lower, "two")
      expect(yield* files.list).toEqual(["Det.jsonl", "det.jsonl"])
      expect(yield* files.read(lower)).toBe("two")
    }).pipe(Effect.provide(memoryGameFilesLayer))
  })
}))

const sharedCases = (checkBytes?: (expected: ReadonlyArray<number> | undefined) => void) =>
  Effect.gen(function* () {
    const files = yield* GameFiles
    const name = gameName
    const missing = Result.fail(new GameFileMissing({ name }))
    const changed = Result.fail(new GameFileChanged({ name }))
    const unicode = Result.fail(new GameTextNotUnicode({ name }))
    const exists = Result.fail(new GameFileExists({ name }))
    const first = "a\u{1f600}"
    const invalid = "\ud800"
    const firstBytes = [0x61, 0xf0, 0x9f, 0x98, 0x80]
    expect(yield* files.list).toEqual([])
    expect(yield* Effect.result(files.read(name))).toEqual(missing)
    expect(yield* Effect.result(files.replace(name, "old", "next"))).toEqual(changed)
    checkBytes?.(undefined)
    expect(yield* Effect.result(files.create(name, invalid))).toEqual(unicode)
    checkBytes?.(undefined)
    expect(yield* Effect.result(files.read(name))).toEqual(missing)

    yield* files.create(name, first)
    expect(yield* files.list).toEqual([name])
    const cases: ReadonlyArray<{
      readonly save: Effect.Effect<void, GameFileCreateError | GameFileReplaceError>
      readonly answer: Result.Result<void, GameFileCreateError | GameFileReplaceError>
      readonly text: string
      readonly bytes: ReadonlyArray<number>
    }> = [
      { save: files.create(name, "different"), answer: exists, text: first, bytes: firstBytes },
      { save: files.create(name, first), answer: exists, text: first, bytes: firstBytes },
      { save: files.replace(name, "old", "different"), answer: changed, text: first, bytes: firstBytes },
      { save: files.replace(name, invalid, "different"), answer: unicode, text: first, bytes: firstBytes },
      { save: files.replace(name, first, "\udfff"), answer: unicode, text: first, bytes: firstBytes },
      { save: files.replace(name, first, first), answer: Result.succeed(undefined), text: first, bytes: firstBytes },
      { save: files.replace(name, first, "b"), answer: Result.succeed(undefined), text: "b", bytes: [0x62] },
    ]
    expect(yield* files.read(name)).toBe(first)
    checkBytes?.(firstBytes)
    for (const row of cases) {
      expect(yield* Effect.result(row.save)).toEqual(row.answer)
      expect(yield* files.read(name)).toBe(row.text)
      checkBytes?.(row.bytes)
    }
  })
