import { Array as Arr, Cause, Effect, Exit, Layer, ManagedRuntime, String } from
  "effect"
import commandProcess from "node:process"
import { gamesHomeFolder, withGames } from "../../program/with-games.ts"
import type { GamesRequest } from "./arguments.ts"
import { executeGames, runGames } from "./command.ts"

const run = (request: GamesRequest) => Effect.flatMap(
  request.folder === undefined
    ? Effect.map(gamesHomeFolder, (home) => `${home}/fourth-out/games`)
    : Effect.succeed(request.folder),
  (folder) => withGames(folder, (program) => executeGames(program, request)),
)

const write = (
  output: typeof commandProcess.stdout, lines: ReadonlyArray<string>,
) => Arr.isReadonlyArrayEmpty(lines) ? Effect.void : Effect.callback<undefined>(
  (resume) => {
    const text = String.ReducerConcat.combineAll(
      Arr.map(lines, (line) => `${line}\n`),
    )
    output.write(text, () => { resume(Effect.succeed(undefined)) })
  },
)

const processArguments = 2
const main = Effect.gen(function* () {
  const args = Arr.drop(commandProcess.argv, processArguments)
  const result = yield* runGames(args, run)
  yield* write(commandProcess.stdout, result.stdout)
  yield* write(commandProcess.stderr, result.stderr)
  return result.code
})

const reported = Effect.tapCause(main, (cause) =>
  write(commandProcess.stderr, [Cause.pretty(cause)]),
)

const runtime = ManagedRuntime.make(Layer.empty)
void runtime.runPromiseExit(reported)
  .finally(runtime.dispose)
  .then((outcome) => {
    Exit.match(outcome, {
      onFailure: () => commandProcess.exit(1),
      onSuccess: (code) => commandProcess.exit(code),
    })
  })
