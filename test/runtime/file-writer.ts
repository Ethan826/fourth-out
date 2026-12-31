import { Array as Arr, Effect, Layer, ManagedRuntime, Match } from "effect"
import { writeFileSync } from "node:fs"
import { argv, stdout } from "node:process"
import { diskGameFiles } from "../../src/runtime/disk-game-files.ts"
import { folderLockLayer } from "../../src/runtime/folder-lock.ts"
import { systemBytes } from "../../src/runtime/identifiers.ts"
import { nodeFileCalls } from "../../src/runtime/node-files.ts"
import { fileName } from "./fixtures.ts"
import { writerLimit, writerName, writerText } from "./writer-text.ts"

const say = (text: string) => Effect.sync(() => { stdout.write(`${text}\n`) })

const writeSafely = (mode: string, folder: string) => Effect.gen(function* () {
  const real = nodeFileCalls(folder)
  const files = yield* diskGameFiles({
    ...real,
    // Widen the window in which a kill can leave a real reserved file.
    write: (handle, bytes) => Effect.sleep("3 millis").pipe(Effect.andThen(real.write(handle, bytes))),
  }, systemBytes)
  yield* Effect.forEach(
    Arr.range(1, writerLimit),
    Effect.fnUntraced(function* (number: number) {
      const name = fileName(writerName(mode, number))
      const text = writerText(number)
      if (mode === "create") {
        yield* files.create(name, text)
      } else {
        yield* files.replace(name, writerText(0), text)
      }
      yield* say(`saved ${String(number)}`)
      yield* Effect.sleep("1 millis")
    }),
    { discard: true },
  )
  yield* stayAlive
}).pipe(Effect.provide(folderLockLayer(folder)))

const writeInPlace = (folder: string) => Effect.forEach(
  Arr.range(1, writerLimit),
  Effect.fnUntraced(function* (number: number) {
    const path = `${folder}/${writerName("replace", number)}`
    const text = writerText(number)
    yield* Effect.sync(() => { writeFileSync(path, text.slice(0, text.length / 2)) })
    yield* say(`partial ${String(number)}`)
    yield* Effect.sleep("1 second")
    yield* Effect.sync(() => { writeFileSync(path, text) })
    yield* say(`saved ${String(number)}`)
  }),
  { discard: true },
)

const [mode, folder] = argv.slice(2)
const stayAlive = Effect.sleep("1 hour").pipe(Effect.repeat({}))
if (mode !== undefined && folder !== undefined) {
  const runtime = ManagedRuntime.make(Layer.empty)
  const command = Match.value(mode).pipe(
    Match.when("control", () => writeInPlace(folder)),
    Match.orElse(() => writeSafely(mode, folder)),
  )
  void runtime.runPromise(command).finally(runtime.dispose)
}
