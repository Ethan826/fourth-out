import { Effect, Layer, ManagedRuntime, Match } from "effect"
import { writeFileSync } from "node:fs"
import { argv } from "node:process"
import { diskGameFiles } from "../../src/runtime/disk-game-files.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"
import { systemBytes } from "../../src/runtime/identifiers.ts"
import { nodeFileCalls } from "../../src/runtime/node-files.ts"
import { fileName } from "./fixtures.ts"
import { writerName, writerText } from "./writer-text.ts"

const say = (text: string) => Effect.sync(() => { writeFileSync(1, `${text}\n`) })

const writeSafely = (mode: string, folder: string) => Effect.gen(function* () {
  const files = yield* diskGameFiles(nodeFileCalls, systemBytes)
  let number = 1
  yield* Effect.gen(function* () {
    const text = writerText(number)
    const name = fileName(writerName(mode, number))
    if (mode === "create") {
      yield* files.create(name, text)
    } else {
      yield* files.replace(name, writerText(number - 1), text)
    }
    yield* say(`saved ${String(number)}`)
    number++
  }).pipe(Effect.forever)
}).pipe(Effect.provide(folderLockLayer(folder)))

const writeInPlace = (folder: string) => Effect.gen(function* () {
  const path = `${folder}/${writerName("replace", 1)}`
  const text = writerText(1)
  yield* Effect.sync(() => { writeFileSync(path, text.slice(0, text.length / 2)) })
  yield* say("partial 1")
  yield* Effect.sleep("1 second")
  yield* Effect.sync(() => { writeFileSync(path, text) })
})

const [mode, folder] = argv.slice(2)
if (mode !== undefined && folder !== undefined) {
  const runtime = ManagedRuntime.make(Layer.empty)
  const command = Match.value(mode).pipe(
    Match.when("control", () => writeInPlace(folder)),
    Match.orElse(() => writeSafely(mode, folder)),
  )
  void runtime.runPromise(command).finally(runtime.dispose)
}
