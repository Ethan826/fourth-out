import { expect, it } from "@effect/vitest"
import { Effect, Option, Result } from "effect"
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs"
import { RandomIdsUnavailable } from "../../src/domain/random-ids.ts"
import {
  TextFileExists, TextFileFailed, TextFileMissing, TextFileNotPlain,
  TextFileNotUnicode, TextFileUncertain, TextFiles,
} from "../../src/domain/text-files.ts"
import { diskTextFiles, diskTextFilesLayer } from "../../src/runtime/disk-text-files.ts"
import type { FileCalls } from "../../src/runtime/file-calls.ts"
import { nodeFileCalls } from "../../src/runtime/node-files.ts"
import { FileCallFailed } from "../../src/runtime/runtime-failure.ts"
import { fixedBytes, temporaryName, withFolder } from "./fixtures.ts"

it.effect("reads links as strict UTF-8 and leaves every kind of occupied name intact", () =>
  withFolder((folder) => Effect.gen(function* () {
    const plain = `${folder}/plain`
    const directory = `${folder}/directory`
    const alias = `${folder}/alias`
    const dangling = `${folder}/dangling`
    const missing = `${folder}/missing`
    const bad = `${folder}/bad`
    const text = "\uFEFFsnowman ☃\r\n"
    writeFileSync(plain, text)
    mkdirSync(directory, { recursive: true })
    symlinkSync("plain", alias)
    symlinkSync("missing", dangling)
    writeFileSync(bad, Uint8Array.of(0xc3, 0x28))
    const files = yield* TextFiles
    expect(yield* files.read(alias)).toBe(text)
    expect(yield* Effect.result(files.read(missing)))
      .toEqual(Result.fail(new TextFileMissing({ path: missing })))
    expect(yield* Effect.result(files.read(directory)))
      .toEqual(Result.fail(new TextFileNotPlain({ path: directory })))
    expect(yield* Effect.result(files.read(bad)))
      .toEqual(Result.fail(new TextFileNotUnicode({ path: bad })))
    for (const path of [plain, directory, alias, dangling]) {
      expect(yield* Effect.result(files.create(path, "replacement")))
        .toEqual(Result.fail(new TextFileExists({ path })))
    }
    expect(readFileSync(plain, "utf8")).toBe(text)
    expect(lstatSync(directory).isDirectory()).toBe(true)
    expect(readlinkSync(alias)).toBe("plain")
    expect(readlinkSync(dangling)).toBe("missing")
    expect(existsSync(missing)).toBe(false)
    expect([...readdirSync(folder)].sort()).toEqual(["alias", "bad", "dangling", "directory", "plain"])
  }).pipe(Effect.provide(diskTextFilesLayer()))),
)

it.effect("refuses a missing parent, trailing slash and lone surrogate before preparation", () =>
  withFolder((folder) => Effect.gen(function* () {
    const orphan = `${folder}/missing/export`
    const slash = `${folder}/slashed/`
    const surrogate = `${folder}/bad-text`
    const files = diskTextFiles(nodeFileCalls,
      () => Effect.die("invalid input requested temporary-name bytes"), Option.none())
    expect(yield* Effect.result(files.create(orphan, "file")))
      .toEqual(Result.fail(new TextFileMissing({ path: orphan })))
    expect(yield* Effect.result(files.create(slash, "file")))
      .toEqual(Result.fail(new TextFileNotPlain({ path: slash })))
    expect(yield* Effect.result(files.create(surrogate, "\ud800")))
      .toEqual(Result.fail(new TextFileNotUnicode({ path: surrogate })))
    expect(readdirSync(folder)).toEqual([])
  })),
)

type Stage = "name" | "reserve" | "write" | "flushFile" | "close" |
  "link" | "after-link" | "flushFolder" | "remove" | "none"

it.effect.each([
  "name", "reserve", "write", "flushFile", "close",
  "link", "after-link", "flushFolder", "remove", "none",
] as const)("reports a fault at %s and leaves the destination in the expected state", (stage) =>
  withFolder((folder) => Effect.gen(function* () {
    const path = `${folder}/published.txt`
    const text = "first\nwhole 😃\n"
    const diagnostic = `failed at ${stage}`
    const error = new FileCallFailed({ code: Option.some("EIO"), detail: diagnostic })
    const files = diskTextFiles((parent) => stageCalls(parent, stage, text, error),
      stage === "name" ? () => Effect.fail(new RandomIdsUnavailable({ detail: diagnostic }))
        : fixedBytes, Option.none())
    const answer = yield* Effect.result(files.create(path, text))
    const expected = failureAt(stage, path, diagnostic)
    expect(answer).toEqual(expected)
    const present = ["close", "after-link", "flushFolder", "remove", "none"].includes(stage)
    expect(existsSync(path)).toBe(present)
    if (present) expect(readFileSync(path, "utf8")).toBe(text)
    const names = present ? ["published.txt"] : []
    if (stage === "remove") names.push(temporaryName)
    expect([...readdirSync(folder)].sort()).toEqual(names.sort())
  })),
)

const failureAt = (stage: Stage, path: string, detail: string) => {
  if (["name", "reserve", "write", "flushFile"].includes(stage)) {
    return Result.fail(new TextFileFailed({ path, detail }))
  }
  if (["link", "after-link", "flushFolder"].includes(stage)) {
    return Result.fail(new TextFileUncertain({ path, detail }))
  }
  return Result.succeed(undefined)
}

const stageCalls = (
  folder: string, stage: Stage, whole: string, failure: FileCallFailed,
): FileCalls<number> => {
  const real = nodeFileCalls(folder)
  const failed = Effect.fail(failure)
  return {
    ...real,
    reserve: (name) => stage === "reserve" ? failed : real.reserve(name),
    write: (handle, bytes) => stage === "write"
      ? Effect.andThen(real.write(handle, bytes.subarray(0, 1)), failed)
      : real.write(handle, bytes),
    flushFile: (handle) => stage === "flushFile" ? failed : real.flushFile(handle),
    close: (handle) => stage === "close" ? Effect.andThen(real.close(handle), failed) : real.close(handle),
    link: (temporary, name) => Effect.gen(function* () {
      expect(readFileSync(`${folder}/${temporary}`, "utf8")).toBe(whole)
      expect(existsSync(`${folder}/${name}`)).toBe(false)
      if (stage === "link") return yield* failed
      yield* real.link(temporary, name)
      if (stage === "after-link") yield* failed
    }),
    flushFolder: stage === "flushFolder" ? failed : real.flushFolder,
    remove: (name) => stage === "remove" ? failed : real.remove(name),
  }
}

it.effect("can publish under a name equal to the first temporary candidate", () =>
  withFolder((folder) => Effect.gen(function* () {
    const files = diskTextFiles(nodeFileCalls, fixedBytes, Option.none())
    const path = `${folder}/${temporaryName}`
    yield* files.create(path, "intentional name")
    expect(readFileSync(path, "utf8")).toBe("intentional name")
    expect(readdirSync(folder)).toEqual([temporaryName])
  })),
)
