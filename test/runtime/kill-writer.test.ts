import { expect, it } from "@effect/vitest"
import { Array as Arr, Clock, Duration, Effect, Random } from "effect"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { child } from "./child.ts"
import { withFolder } from "./fixtures.ts"
import { writerName, writerText } from "./writer-text.ts"

const rounds = 30
const mostRounds = 120
const temporaryFloor = 5
const temporaryPattern = /^\.fourth-out-[0-9a-f]{32}\.tmp(?![\s\S])/

// Thirty kills took 3.3 to 5.7 s alone on GitHub's runners, and 9.0 to 10.9 s
// beside the full suite. At that pace the most rounds of a trial take 44 s.
it.live("leaves whole files through 30 or more process kills during create", () => killTrials("create"), 120_000)
it.live("leaves whole files through 30 or more process kills during replace", () => killTrials("replace"), 120_000)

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
  let temporaryRounds = 0
  // Where in a save a kill lands is chance, so the trial goes on past its
  // rounds until enough kills have left a temporary file.
  for (let round = 0; round < rounds || (temporaryRounds < temporaryFloor && round < mostRounds); round++) {
    const saves = yield* Random.nextIntBetween(2, 5)
    const phase = yield* Random.next
    const answer = yield* withFolder((folder) => killRound(folder, mode, saves, phase))
    if (answer) temporaryRounds++
  }
  expect(temporaryRounds, "rounds that left a reserved temporary file").toBeGreaterThanOrEqual(temporaryFloor)
}).pipe(Random.withSeed(`r01-kill-${mode}`))

// The writer's own saves time the kill, so a slow or a fast machine gives the
// same spread: it comes at a random phase of one save, by the pace so far. A
// writer that stops before its second save fails the wait for that line.
const killRound = (folder: string, mode: "create" | "replace", saves: number, phase: number) => Effect.scoped(Effect.gen(function* () {
  if (mode === "replace") seedReplacement(folder)
  const writer = yield* child([mode, folder])
  expect(yield* writer.line(0)).toBe("saved 1")
  const started = yield* Clock.currentTimeMillis
  expect(yield* writer.line(saves - 1)).toBe(`saved ${String(saves)}`)
  const pace = ((yield* Clock.currentTimeMillis) - started) / (saves - 1)
  yield* Effect.sleep(Duration.millis(phase * pace))
  expect(yield* writer.kill).toBe(true)
  expect(yield* writer.finished).toEqual({ code: null, signal: "SIGKILL" })
  expect(writer.lines).toEqual(Arr.range(1, writer.lines.length).map((number) => `saved ${String(number)}`))
  expect(contentProblems(folder, mode, writer.lines.length)).toEqual([])
  return readdirSync(folder).some((name) => temporaryPattern.test(name))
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
