import { expect, it } from "@effect/vitest"
import { Effect, HashMap, Ref, Result } from "effect"
import {
  GameFileChanged, GameFileExists, GameFileFailed, GameFileNotPlain, GameFileOperation,
  GameFileUncertain, GameTextNotUnicode,
} from "../../src/domain/game-file-errors.ts"
import { GameNameTaken, NotSaved, SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { GameId } from "../../src/domain/game.ts"
import { opened } from "../support/decisions.ts"
import {
  buildProgram, firstEntry, gameId, initialName, initialText, memoryFiles, root, textOf,
} from "./fixtures.ts"
import { firstText, heldImage, receipt, receivedName } from "./receive-fixtures.ts"

const failed = new GameFileFailed({ operation: GameFileOperation.enums.Prepare, detail: "unavailable" })
const uncertainCreate = new GameFileUncertain({ name: receivedName, detail: "durability unknown" })
const uncertainReplace = new GameFileUncertain({ name: initialName, detail: "durability unknown" })
const createUnicode = new GameTextNotUnicode({ name: receivedName })
const replaceUnicode = new GameTextNotUnicode({ name: initialName })
const occupied = textOf(opened(GameId.make("occupant")).entry)

it.effect.each([
  { error: new GameFileExists({ name: receivedName }), refusal: new GameNameTaken({ name: receivedName }), file: occupied },
  { error: failed, refusal: new NotSaved({ refusal: failed }), file: undefined },
  { error: createUnicode, refusal: new NotSaved({ refusal: createUnicode }), file: undefined },
  { error: uncertainCreate, refusal: new SaveUnclear(), file: undefined },
  { error: uncertainCreate, refusal: new SaveUnclear(), file: firstText },
])("reports a receipt create error $error with disk image $file and retries", ({ error, refusal, file }) =>
  Effect.gen(function* () {
    const memory = memoryFiles([])
    const creates: Array<readonly [typeof receivedName, string]> = []
    let replaces = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      create: (name, text) => Effect.suspend(() => {
        creates.push([name, text])
        if (creates.length !== 1) return memory.store.create(name, text)
        if (file !== undefined) memory.texts.set(name, file)
        return Effect.fail(error)
      }),
      replace: (name, before, after) => Effect.suspend(() => {
        replaces += 1
        return memory.store.replace(name, before, after)
      }),
    })
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.fail(refusal))
    expect(yield* Ref.get(held)).toEqual(HashMap.empty())
    expect(memory.texts).toEqual(new Map(file === undefined ? [] : [[receivedName, file]]))
    expect(creates).toEqual([[receivedName, firstText]])
    expect(replaces).toBe(0)
    if (file === occupied) memory.texts.delete(receivedName)
    const wasWritten = file === firstText
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(wasWritten ? 0 : 2, root, firstEntry)))
    expect(creates).toEqual(wasWritten ? [[receivedName, firstText]] : [[receivedName, firstText], [receivedName, firstText]])
    expect(replaces).toBe(0)
    expect(memory.texts).toEqual(new Map([[receivedName, firstText]]))
    expect(yield* Ref.get(held)).toEqual(heldImage(receivedName, firstText, root, firstEntry))
  }),
)

const failures = [
  { error: new GameFileChanged({ name: initialName }), refusal: new SaveUnclear(), closes: true, written: false },
  { error: new GameFileNotPlain({ name: initialName }), refusal: new SaveUnclear(), closes: true, written: false },
  { error: failed, refusal: new NotSaved({ refusal: failed }), closes: false, written: false },
  { error: replaceUnicode, refusal: new NotSaved({ refusal: replaceUnicode }), closes: false, written: false },
  { error: uncertainReplace, refusal: new SaveUnclear(), closes: true, written: false },
  { error: uncertainReplace, refusal: new SaveUnclear(), closes: true, written: true },
]

it.effect.each(failures.flatMap((failure) => [false, true].map((open) => ({ ...failure, open }))))(
  "reports receipt replace error $error with open state $open and written state $written, then retries",
  ({ error, refusal, closes, written, open }) => Effect.gen(function* () {
    const memory = memoryFiles()
    const replaces: Array<readonly [typeof initialName, string, string]> = []
    let creates = 0
    const { program, held } = yield* buildProgram({
      ...memory.store,
      create: (name, text) => Effect.suspend(() => {
        creates += 1
        return memory.store.create(name, text)
      }),
      replace: (name, before, after) => Effect.suspend(() => {
        replaces.push([name, before, after])
        if (replaces.length !== 1) return memory.store.replace(name, before, after)
        if (written) memory.texts.set(name, after)
        return Effect.fail(error)
      }),
    })
    if (open) yield* program.openGame(gameId)
    const prior = yield* Ref.get(held)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.fail(refusal))
    expect(yield* Ref.get(held)).toEqual(closes ? HashMap.empty() : prior)
    expect(memory.texts).toEqual(new Map([[initialName, written ? firstText : initialText]]))
    const attempt = [initialName, initialText, firstText]
    expect(replaces).toEqual([attempt])
    expect(creates).toBe(0)
    expect(yield* Effect.result(program.receiveGame(firstText))).toEqual(Result.succeed(receipt(written ? 0 : 1, root, firstEntry)))
    expect(replaces).toEqual(written ? [attempt] : [attempt, attempt])
    expect(creates).toBe(0)
    expect(memory.texts).toEqual(new Map([[initialName, firstText]]))
    expect(yield* Ref.get(held)).toEqual(heldImage(initialName, firstText, root, firstEntry))
  }),
)
