import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { cwd, env, execPath } from "node:process"
import { executeGames, runGames } from "../../src/facade/games/command.ts"
import { withGames } from "../../src/program/with-games.ts"
import { withFolder } from "../runtime/fixtures.ts"
import { emptyPartialLine, openingText } from "../support/retrosheet-file.ts"
import { initialName, initialText } from "./fixtures.ts"
import { receivedName } from "./receive-fixtures.ts"

const usage = `bun run games list [--folder <path>]
bun run games receive <path> [--folder <path>]
bun run games handoff <file> [--folder <path>] [--to <path>]
bun run games retrosheet <file> --date YYYY-MM-DD [--number 0|1|2] [--folder <path>] [--to <path>]
`
const warning = `Partial Retrosheet file.
Game over: no
Events left out: 0
Stops at inning 1, top, 0 outs
`

it.effect("runs all four package commands with a private home and the documented exit codes", () =>
  withFolder((home) => Effect.sync(() => {
    const input = `${home}/input.jsonl`
    const copy = `${home}/handoff.jsonl`
    const exported = `${home}/event.txt`
    const folder = `${home}/fourth-out/games`
    const bytes = `${home}/invalid-utf8`
    writeFileSync(input, initialText)
    writeFileSync(bytes, Uint8Array.of(0xff))
    expect(packageCommand(home, "list", "--folder", folder, "--wrong"))
      .toEqual({ status: 2, stdout: "", stderr: usage })
    expect(existsSync(folder)).toBe(false)
    expect(packageCommand(home, "receive", input))
      .toEqual({ status: 0, stdout: "det-bal-fixtureg.jsonl: 1 new entry\n", stderr: "" })
    expect(packageCommand(home, "list"))
      .toEqual({ status: 0, stdout: "det-bal-fixtureg.jsonl DET at BAL inning 1, top, 0 outs\n", stderr: "" })
    expect(packageCommand(home, "handoff", receivedName, "--to", copy))
      .toEqual({ status: 0, stdout: `${copy}\n`, stderr: "" })
    expect(packageCommand(home, "retrosheet", receivedName, "--date", "2014-04-01", "--to", exported))
      .toEqual({ status: 0, stdout: `${exported}\n`, stderr: warning })
    const prior = readFileSync(`${folder}/${receivedName}`)
    expect(packageCommand(home, "receive", bytes))
      .toEqual({ status: 1, stdout: "", stderr: `TextFileNotUnicode\n  path: ${bytes}\n` })
    expect(readFileSync(`${folder}/${receivedName}`)).toEqual(prior)
    expect([...readdirSync(folder)].sort()).toEqual([".fourth-out.lock", receivedName])
    expect(readFileSync(copy, "utf8")).toBe(initialText)
    expect(readFileSync(exported, "utf8")).toBe(openingText() + emptyPartialLine)
  })),
)

it.effect("refuses destinations in the store by path, through a link, and by default", () =>
  withFolder((home) => Effect.gen(function* () {
    const folder = `${home}/games`
    const alias = `${home}/alias`
    const nested = `${folder}/nested`
    const nestedAlias = `${home}/nested-alias`
    const original = `${folder}/${initialName}`
    mkdirSync(nested, { recursive: true })
    symlinkSync(folder, alias)
    symlinkSync(nested, nestedAlias)
    writeFileSync(original, initialText)
    const run = (...args: ReadonlyArray<string>) =>
      runGames(args, (request) => withGames(folder, (program) => executeGames(program, request)))
    const direct = `${folder}/export.txt`
    const throughLink = `${alias}/export.txt`
    for (const path of [direct, throughLink, `${nestedAlias}/../export.txt`]) {
      expect(yield* run("handoff", initialName, "--to", path)).toEqual({
        code: 1, stdout: [], stderr: ["DestinationInGameFolder", `  path: ${path}`],
      })
      expect(existsSync(path)).toBe(false)
    }
    const main = `${cwd()}/src/facade/games/main.ts`
    expect(child(home, folder, [
      main, "retrosheet", initialName, "--date", "2014-04-01", "--folder", folder,
    ])).toEqual({
      status: 1, stdout: "",
      stderr: "DestinationInGameFolder\n  path: BAL201404010-partial.txt\n",
    })
    expect([...readdirSync(folder)].sort()).toEqual([".fourth-out.lock", initialName, "nested"])
    const destination = `${nested}/export.jsonl`
    expect(yield* run("handoff", initialName, "--to", destination))
      .toEqual({ code: 0, stdout: [destination], stderr: [] })
    expect(readFileSync(destination, "utf8")).toBe(initialText)
    expect(readFileSync(original, "utf8")).toBe(initialText)
  })),
)

const packageCommand = (home: string, ...args: ReadonlyArray<string>) =>
  child(home, cwd(), ["run", "--silent", "games", ...args])

const child = (home: string, directory: string, args: ReadonlyArray<string>) => {
  const result = spawnSync(execPath, args, {
    cwd: directory, env: { ...env, HOME: home }, encoding: "utf8",
  })
  expect(result.error).toBeUndefined()
  return { status: result.status, stdout: result.stdout, stderr: result.stderr }
}
