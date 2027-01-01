import { Effect, Ref } from "effect"
import {
  GameFileChanged, GameFileFailed, GameFileNotPlain, GameFileOperation,
  GameFileUncertain, GameTextNotUnicode, type GameFileReplaceError,
} from "../../src/domain/game-file-errors.ts"
import { DeviceId } from "../../src/domain/ledger.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import type { proposeAct } from "../../src/features/propose-act.ts"
import { buildProgram, gameId, initialName, memoryFiles } from "./fixtures.ts"
import type { SearchFaults, State, WriteTrouble } from "./save-search.ts"

export type Simulation = Effect.Success<ReturnType<typeof simulate>>

export const simulate = Effect.fnUntraced(function* (
  state: State, faults: SearchFaults, propose: typeof proposeAct, trouble?: WriteTrouble,
) {
  const memory = memoryFiles(state.file === undefined ? [] : [[initialName, state.file]])
  const publications: Array<{ readonly before: string; readonly observed: string | undefined; readonly after: string }> = []
  let nextIdentifier = state.nextIdentifier
  const ids = RandomIds.of({
    game: Effect.succeed(gameId),
    act: Effect.sync(() => DeviceId.make(faults.repeatIdentifier
      ? "repeated" : `proposal-${String(nextIdentifier++)}`)),
  })
  const store = {
    ...memory.store,
    read: (name: typeof initialName) => faults.useHeldText && state.modelHeld !== undefined
      ? Effect.succeed(state.modelHeld) : memory.store.read(name),
    replace: (name: typeof initialName, before: string, after: string) =>
      Effect.suspend(() => {
        const observed = memory.texts.get(name)
        const publish = Effect.gen(function* () {
          if (faults.skipComparison) memory.texts.set(name, after)
          else yield* memory.store.replace(name, before, after)
          publications.push({ before, observed, after })
        })
        return writeEffect(publish, trouble, faults)
      }),
  }
  const { program, held } = yield* buildProgram(store, ids, state.held, propose, faults.commit)
  return {
    program,
    publications,
    stateAfter: Effect.map(Ref.get(held), (snapshot) => ({
      file: memory.texts.get(initialName), held: snapshot, nextIdentifier,
    })),
  }
})

const writeEffect = (
  publish: Effect.Effect<void, GameFileReplaceError>,
  trouble: WriteTrouble | undefined,
  faults: SearchFaults,
): Effect.Effect<void, GameFileReplaceError> => {
  switch (trouble) {
    case "changed": return Effect.fail(new GameFileChanged({ name: initialName }))
    case "not plain": return Effect.fail(new GameFileNotPlain({ name: initialName }))
    case "failed": return Effect.fail(new GameFileFailed({
      operation: GameFileOperation.enums.Prepare, detail: "failed before rename",
    }))
    case "not unicode": return Effect.fail(new GameTextNotUnicode({ name: initialName }))
    case "unclear before": return faults.unclearIsSaved ? Effect.void : unclear
    case "unclear after": return Effect.andThen(publish, unclear)
    case "kill before": return Effect.interrupt
    case "kill after": return Effect.andThen(publish, Effect.interrupt)
    case "lost answer":
    case undefined: return publish
  }
}

const unclear = Effect.fail(new GameFileUncertain({ name: initialName, detail: "uncertain rename" }))
