import { Array as Arr, Effect, Match, Result } from "effect"
import { GamesCommandKind } from "../../domain/games-command.ts"
import { TextFiles, type TextFileStore } from "../../domain/text-files.ts"
import { selectGameFile } from "../../features/game-file-view.ts"
import type { GameProgram } from "../../program/game-program.ts"
import {
  gamesUsage, parseGamesArguments, type GamesRequest,
} from "./arguments.ts"
import {
  handoffLines, listLines, receiptLines, refusalLines, retrosheetLines,
  type GamesLines,
} from "./output.ts"

/** The two streams of lines and the process's exit status. */
export interface GamesAnswer extends GamesLines {
  /** Zero for success, one for refusal, two for wrong arguments. */
  readonly code: number
}

/** Parse before running the command and convert typed failures to output. */
export const runGames = <E, R>(
  args: ReadonlyArray<string>,
  run: (request: GamesRequest) => Effect.Effect<GamesLines, E, R>,
): Effect.Effect<GamesAnswer, never, R> =>
  Result.match(parseGamesArguments(args), {
    onFailure: () => Effect.succeed({
      code: wrongArguments, stdout: Arr.empty(), stderr: gamesUsage,
    }),
    onSuccess: (request) =>
      Effect.match(Effect.suspend(() => run(request)), {
        onFailure: refusalAnswer,
        onSuccess: (lines) => ({ ...lines, code: 0 }),
      }),
  })

/** Execute the parsed command with a Program and an outside-file service. */
export const executeGames = Effect.fnUntraced(function* (
  program: GameProgram, request: GamesRequest,
) {
  const files = yield* TextFiles
  return yield* Match.valueTags(request.command, {
    [kinds.List]: () => Effect.map(program.listGames, listLines),
    [kinds.Receive]: ({ path }) => receiveFrom(program, files, path),
    [kinds.Handoff]: (command) => handoffTo(program, files, command),
    [kinds.Retrosheet]: (command) => retrosheetTo(program, files, command),
  })
})

const wrongArguments = 2
const kinds = GamesCommandKind.enums
const refusalAnswer = (failure: unknown): GamesAnswer =>
  ({ code: 1, stdout: Arr.empty(), stderr: refusalLines(failure) })

type Command = GamesRequest["command"]

const receiveFrom = Effect.fnUntraced(function* (
  program: GameProgram, files: TextFileStore, path: string,
) {
  const text = yield* files.read(path)
  const { name, answer } = yield* program.receiveGameWithName(text)
  return receiptLines(name, answer.added)
})

const handoffTo = Effect.fnUntraced(function* (
  program: GameProgram, files: TextFileStore,
  { file, to }: Extract<Command, { readonly _tag: typeof kinds.Handoff }>,
) {
  const { name, game } = yield* exactFile(program, file)
  const text = yield* program.handoffFile(game.setup.game)
  const path = to ?? name
  yield* files.create(path, text)
  return handoffLines(path)
})

const retrosheetTo = Effect.fnUntraced(function* (
  program: GameProgram, files: TextFileStore,
  { file, to, header }: Extract<Command, {
    readonly _tag: typeof kinds.Retrosheet
  }>,
) {
  const { game } = yield* exactFile(program, file)
  const exported = yield* program.retrosheetFile(game.setup.game, header)
  const path = to ?? exported.name
  yield* files.create(path, exported.text)
  return retrosheetLines(path, exported)
})

const exactFile = (program: GameProgram, file: string) =>
  Effect.flatMap(program.listGames,
    (rows) => Effect.fromResult(selectGameFile(rows, file)),
  )
