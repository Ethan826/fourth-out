import { assert, expect } from "@effect/vitest"
import { Effect, Exit, HashMap, Ref, Result } from "effect"
import { existsSync, writeFileSync } from "node:fs"
import { FolderInUse } from "../../src/domain/folder-lock.ts"
import { SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { withGames } from "../../src/program/with-games.ts"
import { child } from "../runtime/child.ts"
import { withFolder } from "../runtime/fixtures.ts"
import { killAt } from "./crash-aimed.ts"
import { checkRetry, exited, killed, launch, readResult, wire } from "./crash-driver.ts"
import {
  bytesOf, diskProgram, expectDiskBytes, expectFileBytes, expectRecovered, expectSameBytes,
  expectedFiles, localImage, openDisk, requestImage, seed, snapshot,
} from "./crash-images.ts"
import { actIntent, answerLine, firstRequest, requestLine } from "./crash-requests.ts"
import { expectActProposal, folded } from "./fixtures.ts"
import { crlf, receipt } from "./receive-fixtures.ts"

export const externalEdit = () => openDisk((folder) => Effect.gen(function* () {
  const [initial] = seed(folder, "act", firstRequest - 1)
  assert(initial !== undefined)
  const { program, held } = yield* diskProgram
  expect(yield* program.openGame(initial.game)).toEqual(folded(...initial.entries))
  expectDiskBytes(snapshot(folder), { files: expectedFiles([initial]), temporary: new Map() })

  const changed = localImage(firstRequest + 1)
  const changedText = crlf(changed.text)
  yield* editExternally(`${folder}/${initial.name}`, changedText)
  const edited = { files: new Map([[initial.name, bytesOf(changedText)]]), temporary: new Map() }
  expectDiskBytes(snapshot(folder), edited)

  const pending = requestImage("act", firstRequest).entries.at(-1)
  assert(pending !== undefined)
  const intent = actIntent(firstRequest)
  const proposal = yield* program.proposeAct(initial.game, intent, [])
  const entry = expectActProposal(proposal, pending, ...initial.entries)
  expect(yield* Effect.result(program.commitAct(initial.game, intent, entry)))
    .toEqual(Result.fail(new SaveUnclear()))
  expectDiskBytes(snapshot(folder), edited)
  expect(yield* Ref.get(held)).toEqual(HashMap.empty())
  expect(yield* program.openGame(initial.game)).toEqual(folded(...changed.entries))
  expectSameBytes(bytesOf(yield* program.handoffFile(initial.game)), bytesOf(changedText), initial.name)
  expectDiskBytes(snapshot(folder), edited)
}))

// Pass the editor a path because a game-sized argument can exceed Linux's limit.
const editExternally = (target: string, text: string) =>
  withFolder((folder) => Effect.scoped(Effect.gen(function* () {
    const source = `${folder}/edited.jsonl`
    writeFileSync(source, text)
    const editor = yield* child(["program-edit", target, source])
    expect(yield* editor.finished).toEqual(exited)
    expect(editor.lines).toEqual(["edited"])
  })))

export const withheldAnswer = () => withFolder((folder) => Effect.gen(function* () {
  seed(folder, "act", firstRequest - 1)
  const line = yield* Effect.scoped(Effect.gen(function* () {
    const process = yield* launch(folder, "withhold", "act", firstRequest)
    expect(yield* process.finished).toEqual(killed)
    const named = yield* process.line(0)
    expect(named).toBe(requestLine("act", firstRequest))
    expect(process.lines).toEqual([named, `withheld ${named}`])
    return named
  }))
  const next = requestImage("act", firstRequest)
  expectDiskBytes(snapshot(folder), { files: expectedFiles([next]), temporary: new Map() })
  yield* expectRecovered(folder, [next], next.game)
  yield* checkRetry(folder, "act", firstRequest, line, [next], true)
}))

export const competingStarts = () => withFolder((folder) => Effect.scoped(Effect.gen(function* () {
  const winner = yield* launch(folder, "hold", "start", firstRequest)
  const request = requestLine("start", firstRequest)
  // A request line means the first child has acquired the folder lock.
  expect(yield* winner.line(0)).toBe(request)
  const loser = yield* launch(folder, "hold", "start", firstRequest)
  expect(readResult(yield* loser.line(0), "failure")).toEqual(wire(new FolderInUse({ folder })))
  expect(yield* loser.finished).toEqual(exited)
  expect(loser.lines).toHaveLength(1)
  const next = requestImage("start", firstRequest)
  expect(yield* winner.line(1)).toBe(answerLine(1))
  expect(readResult(yield* winner.line(2), "result")).toEqual(wire({
    answer: { _tag: SavedKind.enums.GameStarted, game: folded(...next.entries) },
    reservations: 1,
  }))
  expect(yield* Effect.result(withGames(folder, () => Effect.void)))
    .toEqual(Result.fail(new FolderInUse({ folder })))
  expect(yield* winner.kill).toBe(true)
  expect(yield* winner.finished).toEqual(killed)
  expectDiskBytes(snapshot(folder), { files: expectedFiles([next]), temporary: new Map() })
  const third = yield* launch(folder, "reopen", "start", firstRequest)
  expect(yield* third.finished).toEqual(exited)
  expect(third.lines).toHaveLength(1)
  expect(readResult(yield* third.line(0), "opened")).toEqual(wire(folded(...next.entries)))
  yield* expectRecovered(folder, [next], next.game)
  yield* checkRetry(folder, "start", firstRequest, request, [next], true)
})))

export const exchangeAfterKills = () => withFolder((longer) =>
  withFolder((shorter) => Effect.gen(function* () {
    seed(longer, "act", firstRequest - 1)
    const short = seed(shorter, "receive-more", 1)
    const [oldCopy] = short
    assert(oldCopy !== undefined)
    const { line: longRequest } = yield* killAt(longer, "act", "rename after")
    const { line: shortRequest } = yield* killAt(shorter, "receive-more", "rename before")
    const next = requestImage("act", firstRequest)
    expectDiskBytes(snapshot(longer), { files: expectedFiles([next]), temporary: new Map() })
    const rawShort = snapshot(shorter)
    expectFileBytes(rawShort.files, expectedFiles(short))
    expect(rawShort.temporary.size).toBe(1)
    for (const temporary of rawShort.temporary.values()) {
      expectSameBytes(temporary, bytesOf(next.text), "unpublished receipt")
    }
    yield* expectRecovered(longer, [next], next.game)
    yield* expectRecovered(shorter, short, next.game)
    yield* withGames(longer, (program) => Effect.gen(function* () {
      expect(yield* program.receiveGame(oldCopy.text)).toEqual(receipt(0, ...next.entries))
      expectDiskBytes(snapshot(longer), { files: expectedFiles([next]), temporary: new Map() })
      expectDiskBytes(snapshot(shorter), { files: expectedFiles(short), temporary: new Map() })
    }))
    yield* checkRetry(shorter, "receive-more", firstRequest, shortRequest, short, false)
    expectDiskBytes(snapshot(shorter), snapshot(longer))
    yield* checkRetry(longer, "act", firstRequest, longRequest, [next], true)
    yield* expectRecovered(shorter, [next], next.game)
  })),
)

export const failedBodyCleansUp = () => Effect.gen(function* () {
  const failure = new Error("fixture body failed after the child saved a game")
  let path: string | undefined
  let closed: Effect.Success<ReturnType<typeof launch>>["closed"] | undefined
  const test = withFolder((folder) =>
    Effect.scoped(Effect.gen(function* () {
      path = folder
      const process = yield* launch(folder, "hold", "start", firstRequest)
      closed = process.closed
      expect(yield* process.line(1)).toBe(answerLine(1))
      return yield* Effect.die(failure)
    })).pipe(Effect.ensuring(Effect.sync(() => {
      expect(closed?.()).toEqual(killed)
      expect(existsSync(folder)).toBe(true)
    }))),
  )
  expect(yield* Effect.exit(test)).toEqual(Exit.die(failure))
  assert(path !== undefined)
  expect(existsSync(path)).toBe(false)
})
