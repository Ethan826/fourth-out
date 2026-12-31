import { expect, it } from "@effect/vitest"
import { Array as Arr, Duration, Effect, Random } from "effect"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { child } from "./child.ts"
import { withFolder } from "./fixtures.ts"
import { writerLimit, writerName, writerText } from "./writer-text.ts"

const rounds = 30
const folderEntries = Arr.range(1, writerLimit)

// Thirty process launches took 8.7 s for create and 5.7 s for replace while the Mac also ran tsc and ESLint.
it.live("leaves whole files through 30 process kills during create", () => killTrials("create"), 15_000)
it.live("leaves whole files through 30 process kills during replace", () => killTrials("replace"), 15_000)

it.live("the same disk-content check detects a writer killed while writing in place", () =>
  withFolder((folder) => Effect.scoped(Effect.gen(function* () {
    for (const number of folderEntries) writeFileSync(`${folder}/${writerName("replace", number)}`, writerText(0))
    const writer = yield* child(["control", folder])
    expect(yield* writer.line(0)).toBe("partial 1")
    expect(yield* writer.kill).toBe(true)
    expect(yield* writer.finished).toEqual({ code: null, signal: "SIGKILL" })
    expect(contentProblems(folder, "replace", 0)).toEqual(["replace-1.jsonl has neither the old nor the new whole text"])
  }))),
)

const killTrials = (mode: "create" | "replace") => Effect.gen(function* () {
  let savedRounds = 0
  let temporaryRounds = 0
  for (let round = 0; round < rounds; round++) {
    const delay = yield* Random.nextIntBetween(0, 12)
    const answer = yield* withFolder((folder) => killRound(folder, mode, delay))
    if (answer.saved > 0) savedRounds++
    if (answer.temporary) temporaryRounds++
  }
  expect(savedRounds).toBeGreaterThanOrEqual(25)
  expect(temporaryRounds).toBeGreaterThanOrEqual(5)
}).pipe(Random.withSeed(`r01-kill-${mode}`))

const killRound = (folder: string, mode: "create" | "replace", delay: number) => Effect.scoped(Effect.gen(function* () {
  if (mode === "replace") {
    for (const number of folderEntries) writeFileSync(`${folder}/${writerName(mode, number)}`, writerText(0))
  }
  const writer = yield* child([mode, folder])
  expect(yield* writer.line(0)).toBe("saved 1")
  yield* Effect.sleep(Duration.millis(delay))
  expect(yield* writer.kill).toBe(true)
  expect(yield* writer.finished).toEqual({ code: null, signal: "SIGKILL" })
  expect(writer.lines).toEqual(Arr.range(1, writer.lines.length).map((number) => `saved ${String(number)}`))
  expect(contentProblems(folder, mode, writer.lines.length)).toEqual([])
  return { saved: writer.lines.length, temporary: readdirSync(folder).some((name) => name.endsWith(".tmp")) }
}))

const contentProblems = (folder: string, mode: "create" | "replace", saved: number): ReadonlyArray<string> => {
  const problems: Array<string> = []
  for (const number of folderEntries) {
    const name = writerName(mode, number)
    const path = `${folder}/${name}`
    const text = existsSync(path) ? readFileSync(path, "utf8") : undefined
    const old = mode === "replace" ? writerText(0) : undefined
    if (number <= saved && text !== writerText(number)) problems.push(`${name} is not the acknowledged whole text`)
    if (number === saved + 1 && text !== old && text !== writerText(number)) {
      problems.push(`${name} has neither the old nor the new whole text`)
    }
    if (number > saved + 1 && text !== old) problems.push(`${name} changed before its turn`)
  }
  return problems
}
