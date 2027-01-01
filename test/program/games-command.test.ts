import { expect, it } from "@effect/vitest"
import { Effect, Result } from "effect"
import { TextFileMissing, TextFileNotUnicode, TextFiles } from "../../src/domain/text-files.ts"
import { executeGames, runGames } from "../../src/facade/games/command.ts"
import type { GameProgram } from "../../src/program/game-program.ts"
import { memoryTextFilesLayer } from "../../src/runtime/memory-text-files.ts"
import { fileName } from "../runtime/fixtures.ts"
import { setupEntry } from "../support/encoded.ts"
import { extend } from "../support/export.ts"
import { strikeout } from "../support/plays.ts"
import { calledPlays, emptyPartialLine, openingText } from "../support/retrosheet-file.ts"
import { gameOf } from "../support/step-rows.ts"
import { prefixA } from "../support/worked/section-13-8.ts"
import { boxFourSetup } from "../support/worked/setup.ts"
import { buildProgram, initialName, initialText, memoryFiles, textOf } from "./fixtures.ts"
import { firstText, receivedName } from "./receive-fixtures.ts"

const command = (program: GameProgram, ...args: ReadonlyArray<string>) =>
  runGames(args, (request) => executeGames(program, request))

const success = (...stdout: ReadonlyArray<string>) => ({ code: 0, stdout, stderr: [] })
const refusal = (...stderr: ReadonlyArray<string>) => ({ code: 1, stdout: [], stderr })

const calledText = textOf(...gameOf(prefixA).entries)
const gameText = (id: string, ...plays: ReadonlyArray<ReturnType<typeof strikeout>>) =>
  textOf(...gameOf(extend([setupEntry("1@A", boxFourSetup, id)], ...plays)).entries)

it.effect("lists all rows in the supplied order and names row refusals", () =>
  Effect.gen(function* () {
    const empty = yield* buildProgram(memoryFiles([]).store)
    expect(yield* command(empty.program, "list")).toEqual(success("No games."))
    const duplicate = gameText("duplicate")
    const memory = memoryFiles([
      [fileName("z-playing.jsonl"), gameText("in-play", strikeout("d1"))],
      [fileName("y-ended.jsonl"), calledText],
      [fileName("x-refused.jsonl"), gameText("replay-refused", strikeout("d2"))],
      [fileName("w-broken.jsonl"), "bad header"],
      [fileName("v-copy.jsonl"), duplicate],
      [fileName("a-copy.jsonl"), duplicate],
    ])
    const { program } = yield* buildProgram(memory.store)
    expect(yield* command(program, "list", "--folder", "ignored-by-fixture")).toEqual(success(
      "z-playing.jsonl DET at BAL inning 1, top, 1 out",
      "y-ended.jsonl DET at BAL over",
      "x-refused.jsonl DET at BAL cannot be replayed",
      "w-broken.jsonl NotHandoffFile",
      "v-copy.jsonl GameInSeveralFiles",
      "a-copy.jsonl GameInSeveralFiles",
    ))
  }).pipe(Effect.provide(memoryTextFilesLayer())),
)

it.effect("selects an exact listed name and gives the complete row refusal", () =>
  Effect.gen(function* () {
    const copies = gameText("duplicate")
    const { program } = yield* buildProgram(memoryFiles([
      [initialName, initialText], [fileName("broken.jsonl"), "bad header"],
      [fileName("copy1.jsonl"), copies], [fileName("copy2.jsonl"), copies],
    ]).store)
    expect(yield* command(program, "handoff", "Box.jsonl"))
      .toEqual(refusal("NoSuchGameFile", "  name: Box.jsonl"))
    expect(yield* command(program, "handoff", "absent.jsonl"))
      .toEqual(refusal("NoSuchGameFile", "  name: absent.jsonl"))
    expect(yield* command(program, "handoff", "broken.jsonl")).toEqual(refusal("NotHandoffFile"))
    expect(yield* command(program, "handoff", "copy1.jsonl")).toEqual(refusal(
      "GameInSeveralFiles", "  names:", "    0: copy2.jsonl",
    ))
    const outside = yield* TextFiles
    expect(yield* Effect.result(outside.read("Box.jsonl")))
      .toEqual(Result.fail(new TextFileMissing({ path: "Box.jsonl" })))
  }).pipe(Effect.provide(memoryTextFilesLayer())),
)

it.effect("receives new, newer, older, and cut files and refuses invalid UTF-8 before Program", () =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const { program } = yield* buildProgram(memory.store)
    const outside = yield* TextFiles
    const traced: GameProgram = {
      ...program,
      receiveGameWithName: (text) => Effect.suspend(() => {
        received.push(text)
        return program.receiveGameWithName(text)
      }),
    }
    const received: Array<string> = []
    const cut = initialText.replace('{"entries":1}\n', "")
    yield* outside.create("first.txt", initialText)
    yield* outside.create("newer.txt", firstText)
    yield* outside.create("cut.txt", cut)
    expect([...memory.texts]).toEqual([])
    expect(yield* command(traced, "receive", "first.txt"))
      .toEqual(success("det-bal-fixtureg.jsonl: 1 new entry"))
    expect([...memory.texts]).toEqual([[receivedName, initialText]])
    expect(yield* command(traced, "receive", "newer.txt"))
      .toEqual(success("det-bal-fixtureg.jsonl: 1 new entry"))
    expect([...memory.texts]).toEqual([[receivedName, firstText]])
    expect(yield* command(traced, "receive", "first.txt"))
      .toEqual(success("det-bal-fixtureg.jsonl: 0 new entries"))
    expect([...memory.texts]).toEqual([[receivedName, firstText]])
    expect(yield* command(traced, "receive", "cut.txt")).toEqual(refusal(
      "HandoffIncomplete", "  stated: None", "  found: 1",
    ))
    expect([...memory.texts]).toEqual([[receivedName, firstText]])
    const invalid = command(traced, "receive", "bytes.bin").pipe(
      Effect.provideService(TextFiles, {
        ...outside,
        read: (path) => Effect.fail(new TextFileNotUnicode({ path })),
      }),
    )
    expect(yield* invalid).toEqual(refusal("TextFileNotUnicode", "  path: bytes.bin"))
    expect(received).toEqual([initialText, firstText, initialText, cut])
    expect([...memory.texts]).toEqual([[receivedName, firstText]])
    expect(memory.saves).toEqual([
      { name: receivedName, before: undefined, after: initialText },
      { name: receivedName, before: initialText, after: firstText },
    ])
  }).pipe(Effect.provide(memoryTextFilesLayer())),
)

it.effect("writes default handoff and Retrosheet paths and an explicit plain path", () =>
  Effect.gen(function* () {
    const finished = fileName("called.jsonl")
    const memory = memoryFiles([
      [initialName, gameText("setup-only")], [finished, calledText],
    ])
    const { program } = yield* buildProgram(memory.store)
    const outside = yield* TextFiles
    expect(yield* command(program, "handoff", initialName)).toEqual(success(initialName))
    expect(yield* outside.read(initialName)).toBe(gameText("setup-only"))
    const warning = [
      "Partial Retrosheet file.", "Game over: no", "Events left out: 0",
      "Stops at inning 1, top, 0 outs",
    ]
    const numberZero = ["--date", "2014-04-01"]
    expect(yield* command(program, "retrosheet", initialName, ...numberZero))
      .toEqual({ code: 0, stdout: ["BAL201404010-partial.txt"], stderr: warning })
    expect(yield* outside.read("BAL201404010-partial.txt")).toBe(openingText() + emptyPartialLine)
    const path = "./plain.txt"
    expect(yield* command(program, "retrosheet", initialName, ...numberZero, "--to", path))
      .toEqual({ code: 0, stdout: [path], stderr: warning })
    expect(yield* outside.read(path)).toBe(openingText() + emptyPartialLine)
    expect(yield* command(program, "retrosheet", finished, ...numberZero)).toEqual(success(
      "BAL201404010.txt", "Omitted gameCalled: notInSubset",
    ))
    expect(yield* outside.read("BAL201404010.txt")).toBe(openingText() + calledPlays)
    expect(memory.saves).toEqual([])
  }).pipe(Effect.provide(memoryTextFilesLayer())),
)
