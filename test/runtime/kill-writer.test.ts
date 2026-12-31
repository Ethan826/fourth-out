import { expect, it } from "@effect/vitest"
import { Array as Arr, Duration, Effect, Random } from "effect"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { child } from "./child.ts"
import { withFolder } from "./fixtures.ts"
import { writerName, writerText } from "./writer-text.ts"

const rounds = 30
const temporaryPattern = /^\.fourth-out-[0-9a-f]{32}\.tmp(?![\s\S])/

// Thirty full-speed kills took 7.3 s for create and 6.9 s for replace locally.
// Leave headroom for process launches when the full suite runs on the shared Mac.
it.live("leaves whole files through 30 process kills during create", () => killTrials("create"), 15_000)
it.live("leaves whole files through 30 process kills during replace", () => killTrials("replace"), 15_000)

it.live("the same disk-content check detects a writer killed while writing in place", () =>
  withFolder((folder) => Effect.scoped(Effect.gen(function* () {
    seedReplacement(folder)
    const writer = yield* child(["control", folder])
    expect(yield* writer.line(0)).toBe("partial 1")
    expect(yield* writer.kill).toBe(true)
    expect(yield* writer.finished).toEqual({ code: null, signal: "SIGKILL" })
    expect(contentProblems(folder, "replace", 0)).toEqual(["replace.jsonl has neither the last announced nor the next whole text"])
  }))),
)

const killTrials = (mode: "create" | "replace") => Effect.gen(function* () {
  let savedRounds = 0
  let temporaryRounds = 0
  for (let round = 0; round < rounds; round++) {
    const delay = yield* Random.nextIntBetween(12, 28)
    const answer = yield* withFolder((folder) => killRound(folder, mode, delay))
    if (answer.saved > 1) savedRounds++
    if (answer.temporary) temporaryRounds++
  }
  expect(savedRounds, "rounds with a save printed after the first line").toBeGreaterThanOrEqual(25)
  expect(temporaryRounds, "rounds that left a reserved temporary file").toBeGreaterThanOrEqual(5)
}).pipe(Random.withSeed(`r01-kill-${mode}`))

const killRound = (folder: string, mode: "create" | "replace", delay: number) => Effect.scoped(Effect.gen(function* () {
  if (mode === "replace") seedReplacement(folder)
  const writer = yield* child([mode, folder])
  expect(yield* writer.line(0)).toBe("saved 1")
  yield* Effect.sleep(Duration.millis(delay))
  expect(yield* writer.kill).toBe(true)
  expect(yield* writer.finished).toEqual({ code: null, signal: "SIGKILL" })
  expect(writer.lines).toEqual(Arr.range(1, writer.lines.length).map((number) => `saved ${String(number)}`))
  expect(contentProblems(folder, mode, writer.lines.length)).toEqual([])
  return { saved: writer.lines.length, temporary: readdirSync(folder).some((name) => temporaryPattern.test(name)) }
}))

const seedReplacement = (folder: string) => {
  writeFileSync(`${folder}/${writerName("replace", 0)}`, writerText(0))
}

const contentProblems = (folder: string, mode: "create" | "replace", saved: number): ReadonlyArray<string> => {
  const problems: Array<string> = []
  const expected = new Set([".fourth-out.lock"])
  const next = saved + 1
  const read = (name: string) => {
    expected.add(name)
    const path = `${folder}/${name}`
    return existsSync(path) ? readFileSync(path, "utf8") : undefined
  }
  if (mode === "replace") {
    // Later replacements can supersede earlier announced saves in this file.
    const name = writerName(mode, saved)
    const text = read(name)
    if (text !== writerText(saved) && text !== writerText(next)) {
      problems.push(`${name} has neither the last announced nor the next whole text`)
    }
  } else {
    for (let number = 1; number <= saved; number++) {
      const name = writerName(mode, number)
      if (read(name) !== writerText(number)) problems.push(`${name} is not the acknowledged whole text`)
    }
    const name = writerName(mode, next)
    const text = read(name)
    if (text !== undefined && text !== writerText(next)) problems.push(`${name} is a partial next save`)
  }
  for (const name of readdirSync(folder)) {
    if (!expected.has(name) && !temporaryPattern.test(name)) problems.push(`${name} changed before its turn`)
  }
  return problems
}
