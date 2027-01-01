import { expect, it } from "@effect/vitest"
import { Effect, HashMap, Option, Predicate, Ref, Result } from "effect"
import { GameFiles } from "../../src/domain/game-files.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { ReceiveAction, type ReceivePlan } from "../../src/domain/saved-game.ts"
import { makeGameProgram } from "../../src/program/game-program.ts"
import type { OpenGames } from "../../src/program/game-session.ts"
import { fileName } from "../runtime/fixtures.ts"
import { firstEntry, folded, initialName, initialText, memoryFiles, fixtureIds, root } from "./fixtures.ts"
import { firstText, receipt } from "./receive-fixtures.ts"

const customName = fileName("custom.jsonl")
const opened = { name: initialName, text: initialText, game: folded(root) }

it.effect.each([
  { write: { _tag: ReceiveAction.enums.Create, name: customName }, disk: firstText,
    saves: [{ name: customName, before: undefined, after: firstText }], reads: [initialName] },
  { write: { _tag: ReceiveAction.enums.Replace, opened }, disk: firstText,
    saves: [{ name: initialName, before: initialText, after: firstText }], reads: [initialName] },
  { write: { _tag: ReceiveAction.enums.Compare, opened }, disk: initialText,
    saves: [], reads: [initialName, initialName] },
] satisfies ReadonlyArray<{
  write: ReceivePlan["write"], disk: string,
  saves: ReturnType<typeof memoryFiles>["saves"], reads: ReadonlyArray<typeof initialName>,
}>)("executes the injected $write._tag decision with its name and answer", ({ write, disk, saves, reads }) =>
  Effect.gen(function* () {
    const memory = memoryFiles()
    const held = yield* Ref.make<OpenGames>(HashMap.empty())
    const answer = receipt(4, root, firstEntry)
    const program = yield* makeGameProgram(held, undefined, undefined, (local, entries) => {
      expect(local).toEqual(Option.some(opened))
      expect(entries).toEqual([root])
      return Result.succeed({ answer, write })
    }).pipe(
      Effect.provideService(GameFiles, memory.store),
      Effect.provideService(RandomIds, fixtureIds),
    )
    expect(yield* Effect.result(program.receiveGame(initialText))).toEqual(Result.succeed(answer))
    expect(memory.saves).toEqual(saves)
    expect(memory.reads).toEqual(reads)
    const name = Predicate.isTagged(write, ReceiveAction.enums.Create) ? customName : initialName
    expect(memory.texts.get(name)).toBe(disk)
    if (name === customName) expect(memory.texts.get(initialName)).toBe(initialText)
  }),
)
