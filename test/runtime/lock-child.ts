import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import { argv, exit, send, stdin, stdout } from "node:process"
import { FolderLock } from "../../src/domain/folder-lock.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"

const say = (text: string) => Effect.sync(() => {
  if (send === undefined) {
    stdout.write(`${text}\n`)
  } else {
    send(text)
  }
})
const stayAlive = Effect.sleep("1 hour").pipe(Effect.repeat({}))

const holdLock = (folder: string) => Effect.gen(function* () {
  yield* FolderLock
  yield* say("held")
  yield* stayAlive
}).pipe(
  Effect.provide(folderLockLayer(folder)),
  Effect.catchTag("FolderInUse", () => say("busy")),
  Effect.catchTag("FolderLockUnusable", () => say("unusable")),
)

const raceForLock = (folder: string) => Effect.gen(function* () {
  stdin.once("end", () => exit(0))
  yield* say("ready")
  yield* Effect.callback<undefined>((resume) => {
    stdin.once("data", () => { resume(Effect.succeed(undefined)) })
  })
  yield* holdLock(folder)
})

const [mode, folder] = argv.slice(2)
if (mode !== undefined && folder !== undefined) {
  const runtime = ManagedRuntime.make(Layer.empty)
  const command = mode === "contender" ? raceForLock(folder) : holdLock(folder)
  void runtime.runPromise(command).finally(runtime.dispose)
}
