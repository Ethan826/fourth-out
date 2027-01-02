import { Duration, Effect, HashMap, Layer, ManagedRuntime, Predicate, Ref, Result } from "effect"
import { readFileSync, writeFileSync } from "node:fs"
import { argv, exit } from "node:process"
import { GameFiles } from "../../src/domain/game-files.ts"
import type { GameSetup } from "../../src/domain/game.ts"
import { DeviceId, EntryKind } from "../../src/domain/ledger.ts"
import { RandomIds } from "../../src/domain/random-ids.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { ScorerAnswerKind } from "../../src/domain/scorer-intent.ts"
import { decodeLedger, encodeLedger } from "../../src/format/handoff/index.ts"
import { makeGameProgram, type GameProgram } from "../../src/program/game-program.ts"
import type { OpenGames } from "../../src/program/game-session.ts"
import { diskGameFiles } from "../../src/runtime/disk-game-files.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"
import { systemBytes } from "../../src/runtime/identifiers.ts"
import { die, instrumentDisk, say, type ChildMode } from "./crash-calls.ts"
import {
  actIntent, answerLine, crashName, expectedEntries, requestDevice,
  requestLine, retryDeviceFor, retryLine, streamLength, targetGame, type RequestKind,
} from "./crash-requests.ts"

const isRequestKind = (kind: string | undefined): kind is RequestKind =>
  kind === "start" || kind === "act" || kind === "receive-new" || kind === "receive-more"

const isMode = (mode: string | undefined): mode is ChildMode =>
  mode === "aim" || mode === "stream" || mode === "retry" || mode === "hold" ||
  mode === "reopen" || mode === "withhold" || mode === "early" || mode === "in-place"

const prepare = (text: string): GameSetup => {
  const read = decodeLedger(text)
  if (Result.isFailure(read)) return exit(2)
  const { act } = read.success[0]
  return Predicate.isTagged(act, EntryKind.enums.Setup) ? act.setup : exit(2)
}

const saveAct = Effect.fnUntraced(function* (
  program: GameProgram, number: number, earlier: ReadonlyArray<DeviceId>,
) {
  const game = targetGame("act", number)
  const intent = actIntent(number)
  const proposal = yield* program.proposeAct(game, intent, earlier)
  if (Predicate.isTagged(proposal, SavedKind.enums.AlreadySaved)) {
    return { answer: proposal }
  }
  if (!Predicate.isTagged(proposal, ScorerAnswerKind.enums.Proposal)) {
    return yield* Effect.die(proposal)
  }
  return { proposal, answer: yield* program.commitAct(game, intent, proposal.entry) }
})

const call = Effect.fnUntraced(function* (
  program: GameProgram, setup: GameSetup, kind: RequestKind, number: number,
  earlier: ReadonlyArray<DeviceId>,
) {
  if (kind === "act") return yield* saveAct(program, number, earlier)
  if (kind === "start") {
    return { answer: yield* program.startGame(targetGame(kind, number), setup) }
  }
  const text = yield* Effect.fromResult(encodeLedger(expectedEntries(setup, kind, number)))
  // Handoff permits CRLF, while a newly published file must use canonical LF.
  return { answer: yield* program.receiveGame(text.replaceAll("\n", "\r\n")) }
})

const run = Effect.fnUntraced(function* (
  folder: string, setup: GameSetup, mode: ChildMode,
  kind: RequestKind, index: number, selector: string,
) {
  const disk = instrumentDisk(mode, selector, `${folder}/${crashName(targetGame(kind, index))}`)
  let number = index
  const ids = RandomIds.of({
    game: Effect.sync(() => targetGame(kind, number)),
    act: Effect.sync(() => mode === "retry"
      ? retryDeviceFor(kind) : requestDevice(kind, number)),
  })
  const store = yield* diskGameFiles(disk.callsFor, systemBytes)
  const held = yield* Ref.make<OpenGames>(HashMap.empty())
  const program = yield* makeGameProgram(held).pipe(
    Effect.provideService(GameFiles, store),
    Effect.provideService(RandomIds, ids),
  )
  if (mode === "reopen") {
    const game = yield* program.openGame(targetGame(kind, number))
    say(`opened ${JSON.stringify(game)}`)
    return
  }
  const earlier = mode === "retry" && kind === "act" && selector !== "-"
    ? [DeviceId.make(selector)] : []
  const count = mode === "stream" ? streamLength : 1
  for (let offset = 0; offset < count; offset += 1) {
    number = index + offset
    const label = mode === "retry"
      ? retryLine(kind, number, selector) : requestLine(kind, number)
    disk.nameRequest(label)
    say(label)
    if (mode === "early") say(answerLine(offset + 1))
    const answer = yield* call(program, setup, kind, number, earlier)
    if (mode === "withhold") die(`withheld ${label}`)
    say(answerLine(offset + 1))
    if (mode === "retry" || mode === "hold") {
      say(`result ${JSON.stringify({ ...answer, reservations: disk.reservations() })}`)
    }
  }
  if (mode === "stream" || mode === "hold") yield* stayAlive
})

// Let unattended fixtures release their lock if the test runner disappears.
const stayAlive = Effect.sleep(Duration.minutes(2))

const [command, folder, input, mode, kind, index, selector] = argv.slice(2)
if (command === "program-edit" && folder !== undefined && input !== undefined &&
  mode === undefined) {
  writeFileSync(folder, readFileSync(input))
  say("edited")
  exit(0)
}
if (command !== "program" || folder === undefined || input === undefined ||
  !isMode(mode) || !isRequestKind(kind) || index === undefined ||
  !/^[1-9][0-9]*$/u.test(index) || !Number.isSafeInteger(Number(index)) ||
  selector === undefined) exit(2)

const runtime = ManagedRuntime.make(Layer.empty)
const job = run(folder, prepare(input), mode, kind, Number(index), selector).pipe(
  Effect.provide(folderLockLayer(folder)),
  Effect.result,
  Effect.tap((result) => Effect.sync(() => {
    if (Result.isFailure(result)) {
      say(`failure ${JSON.stringify(result.failure)}`)
    }
  })),
)
void runtime.runPromise(job).finally(runtime.dispose)
