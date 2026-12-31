import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Predicate from "effect/Predicate"
import * as Queue from "effect/Queue"
import { argv, execPath, once, removeListener, stdout } from "node:process"

const say = (text: string) => Effect.sync(() => { stdout.write(`${text}\n`) })

const contender = Effect.fnUntraced(function* (folder: string) {
  const reports = yield* Queue.unbounded<string>()
  const process = yield* Effect.acquireRelease(
    Effect.sync(() => Bun.spawn([execPath, "test/runtime/lock-child.ts", "contender", folder], {
      stdin: "pipe", stdout: "ignore", stderr: "inherit",
      ipc: (message) => {
        if (Predicate.isString(message)) Queue.offerUnsafe(reports, message)
      },
      onExit: () => { Queue.offerUnsafe(reports, "exited") },
    })),
    (process) => stop(process),
  )
  return {
    report: Queue.take(reports),
    go: Effect.sync(() => {
      process.stdin.write("start")
      process.stdin.flush()
    }),
    stop: stop(process),
  }
})

const stop = Effect.fnUntraced(function* (process: ReturnType<typeof Bun.spawn>) {
  if (process.exitCode === null && process.signalCode === null) {
    process.kill("SIGKILL")
  }
  yield* Effect.tryPromise({ try: () => process.exited, catch: () => "Could not reap contender" }).pipe(
    Effect.orDie,
  )
  return process.signalCode
})

const race = (folder: string) => Effect.scoped(Effect.gen(function* () {
  const contenders = yield* Effect.forEach(Arr.range(1, 12), () => contender(folder))
  yield* Effect.forEach(contenders, (child) => child.report.pipe(Effect.andThen(say)), { discard: true })
  yield* Effect.forEach(contenders, (child) => child.go, { discard: true })
  const reports = yield* Effect.forEach(contenders, (child) => child.report)
  yield* Effect.forEach(reports, say, { discard: true })
  const winner = contenders[reports.indexOf("held")]
  if (winner === undefined) return
  const signal = yield* winner.stop
  yield* say(signal ?? "holder exited on its own")
  const next = yield* contender(folder)
  yield* next.report
  yield* next.go
  yield* next.report.pipe(Effect.andThen(say))
}))

const [, , , folder] = argv
const terminated = Effect.callback<undefined>((resume) => {
  const onSignal = () => { resume(Effect.succeed(undefined)) }
  once("SIGTERM", onSignal)
  return Effect.sync(() => { removeListener("SIGTERM", onSignal) })
})

if (folder !== undefined) {
  const runtime = ManagedRuntime.make(Layer.empty)
  void runtime.runPromise(Effect.raceFirst(race(folder), terminated)).finally(runtime.dispose)
}
