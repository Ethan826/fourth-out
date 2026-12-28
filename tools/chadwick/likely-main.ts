import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { exit } from "node:process"
import { Array as Arr, Result, String as Str } from "effect"
import { decodeLikelyResults, encodeLikelyResults } from
  "../../src/format/likely-results/index.ts"
import { addLikelyFile, emptyLikelyBuild, likelyTable, type LikelyBuild } from
  "./likely-build.ts"
import { checkFileWithReplays } from "./report.ts"
import { sortedTally } from "./tally.ts"

const corpusFiles = 330
const yearLength = 4
const output = "assets/likely-results.txt"
const byteLimit = 40_000

const attempt = <Value>(operation: () => Value) =>
  Result.try({ try: operation, catch: String })

const eventFiles = () => readdirSync("data/cwevent").filter((name) =>
  /^(201[0-9]|2023).*\.EV[AN]\.csv$/u.test(name))

const check = (name: string) => {
  const original = name.replace(/\.csv$/u, Str.empty)
  const year = Number(name.slice(0, yearLength))
  return attempt(() => checkFileWithReplays(
    readFileSync(`data/retrosheet/${original}`, "utf8"),
    readFileSync(`data/cwevent/${name}`, "utf8"), year))
}

const add = (running: Result.Result<LikelyBuild, string>, name: string) =>
  Result.flatMap(running, (build) =>
    Result.flatMap(check(name), (checked) => addLikelyFile(build, checked)))

const tallyLine = ([name, amount]: readonly [string, number]) =>
  `${name} ${String(amount)}`

const report = (build: LikelyBuild, rows: number) => {
  console.log(Arr.join([
    `Games used ${String(build.gamesUsed)}`,
    `Games skipped ${String(build.gamesSkipped)}`,
    "Plays by button",
    ...Arr.map(sortedTally(build.plays), tallyLine),
    "Plays left out by reason",
    ...Arr.map(sortedTally(build.omitted), tallyLine),
    `Rows ${String(rows)}`,
  ], "\n"))
}

const build = Result.gen(function* () {
  const files = yield* attempt(eventFiles)
  const fileCount = Arr.length(files)
  if (fileCount !== corpusFiles) {
    const expected = `Expected ${String(corpusFiles)} CSVs`
    return yield* Result.fail(`${expected}, found ${String(fileCount)}`)
  }
  const counts = yield* Arr.reduce(files, Result.succeed(emptyLikelyBuild), add)
  const table = likelyTable(counts)
  report(counts, Arr.length(table))
  const text = yield* encodeLikelyResults(table)
  yield* decodeLikelyResults(text)
  // Version-one tokens and the notice are ASCII, one byte per character.
  const bytes = Str.length(text)
  if (bytes > byteLimit) {
    return yield* Result.fail(`Table is ${String(bytes)} bytes`)
  }
  return yield* attempt(() => {
    mkdirSync("assets", { recursive: true })
    writeFileSync(output, text)
  })
})

if (Result.isFailure(build)) {
  console.error(build.failure)
  exit(1)
}
