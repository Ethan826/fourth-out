import { expect, it } from "@effect/vitest"
import { Effect, Result } from "effect"
import { NoSuchGameFile, NotSaved } from "../../src/domain/game-store-refusals.ts"
import { GamesCommandKind } from "../../src/domain/games-command.ts"
import { TextFileFailed } from "../../src/domain/text-files.ts"
import { parseGamesArguments } from "../../src/facade/games/arguments.ts"
import { runGames } from "../../src/facade/games/command.ts"
import { refusalLines } from "../../src/facade/games/output.ts"

const usage = [
  "bun run games list [--folder <path>]",
  "bun run games receive <path> [--folder <path>]",
  "bun run games handoff <file> [--folder <path>] [--to <path>]",
  "bun run games retrosheet <file> --date YYYY-MM-DD [--number 0|1|2] [--folder <path>] [--to <path>]",
]

it.effect.each([
  { args: ["list", "--weird"] },
  { args: ["list", "--to", "there"] },
  { args: ["list", "--folder", "a", "--folder", "a"] },
  { args: ["list", "--folder"] },
  { args: ["handoff", "game.jsonl", "--to"] },
  { args: ["handoff", "game.jsonl", "--date", "2014-04-01"] },
  { args: ["receive", "file", "--number", "0"] },
  { args: [] },
  { args: ["not-a-command"] },
  { args: ["receive"] },
  { args: ["list", "extra"] },
  { args: ["handoff", "game.jsonl", "extra"] },
  { args: ["receive", "-"] },
  { args: ["receive", "-name"] },
  { args: ["retrosheet", "game.jsonl"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-4-01"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-04-01\n"] },
  { args: ["retrosheet", "game.jsonl", "--date", "0999-01-01"] },
  { args: ["retrosheet", "game.jsonl", "--date", "1900-02-29"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-04-31"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-04-01", "--number", "03"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-04-01", "--number", "3"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-04-01", "--number", "-1"] },
  { args: ["retrosheet", "game.jsonl", "--date", "2014-04-01", "--number", " 1"] },
])("rejects $args before calling the folder runner", ({ args }) =>
  Effect.gen(function* () {
    let calls = 0
    const answer = yield* runGames(args, () => {
      calls += 1
      return Effect.fail("unexpected file operation")
    })
    expect(answer).toEqual({ code: 2, stdout: [], stderr: usage })
    expect(calls).toBe(0)
  }),
)

it("accepts a leap-century date and a dash-leading name after the terminator", () => {
  expect(parseGamesArguments([
    "retrosheet", "--date", "2000-02-29", "--number", "2",
    "--folder", "games", "--", "-my-game.jsonl",
  ])).toEqual(Result.succeed({
    folder: "games", command: {
      _tag: GamesCommandKind.enums.Retrosheet, file: "-my-game.jsonl", to: undefined,
      header: { date: { year: 2000, month: 2, day: 29 }, number: 2 },
    },
  }))
})

it("renders a nested refusal and keeps controls on a single line", () => {
  const error = new NotSaved({ refusal: new TextFileFailed({
    path: "game\nname\r\u0085\u2028.jsonl", detail: "cannot\tread",
  }) })
  expect(refusalLines(error)).toEqual([
    "NotSaved",
    "  refusal: TextFileFailed",
    "    path: game\\u000aname\\u000d\\u0085\\u2028.jsonl",
    "    detail: cannot\\u0009read",
  ])
  expect(refusalLines(new NoSuchGameFile({ name: "game\nname.jsonl" })))
    .toEqual(["NoSuchGameFile", "  name: game\\u000aname.jsonl"])
})
