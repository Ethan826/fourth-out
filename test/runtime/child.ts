import { Data, Effect } from "effect"
import { spawn } from "node:child_process"

class ChildFailed extends Data.TaggedError("ChildFailed")<{ readonly detail: string }> {}

export const child = (arguments_: ReadonlyArray<string>) => Effect.acquireRelease(
  Effect.sync(() => observe(arguments_)),
  (process) => process.stop,
)

const observe = (arguments_: ReadonlyArray<string>) => {
  const fixture = scriptFor(arguments_[0])
  const process = spawn("bun", [fixture, ...arguments_], { stdio: ["ignore", "pipe", "inherit"] })
  const watchers = new Set<() => void>()
  const lines: Array<string> = []
  let pending = ""
  let failed: string | undefined
  let closed: { readonly code: number | null; readonly signal: string | null } | undefined
  const notify = () => {
    for (const watcher of watchers) watcher()
  }
  process.stdout.setEncoding("utf8")
  process.stdout.on("data", (chunk) => {
    const parts = (pending + chunk).split("\n")
    pending = parts.pop() ?? ""
    lines.push(...parts)
    notify()
  })
  process.on("error", ({ message }) => {
    failed = message
    notify()
  })
  process.on("close", (code, signal) => {
    closed = { code, signal }
    notify()
  })
  const wait = <A, E>(read: () => Effect.Effect<A, E> | undefined) =>
    Effect.callback<A, E>((resume) => {
      const changed = () => {
        const answer = read()
        if (answer === undefined) return
        watchers.delete(changed)
        resume(answer)
      }
      watchers.add(changed)
      changed()
      return Effect.sync(() => { watchers.delete(changed) })
    })
  const finished = wait(() => closed === undefined ? undefined : Effect.succeed(closed))
  const kill = Effect.sync(() => closed === undefined && process.kill("SIGKILL"))
  const stop = Effect.sync(() => {
    if (closed === undefined) process.kill(arguments_[0] === "race" ? "SIGTERM" : "SIGKILL")
  })
  return {
    lines,
    kill,
    finished,
    closed: () => closed,
    line: (index: number) => wait(() => {
      const answer = lines[index]
      if (answer !== undefined) return Effect.succeed(answer)
      if (failed !== undefined || closed !== undefined) {
        return Effect.fail(new ChildFailed({ detail: failed ?? `Child exited before line ${String(index)}` }))
      }
      return undefined
    }),
    stop: Effect.andThen(stop, Effect.asVoid(finished)),
  }
}

const scriptFor = (mode: string | undefined) => {
  if (mode === "program" || mode === "program-edit") return "test/program/crash-child.ts"
  if (mode === "race") return "test/runtime/lock-race.ts"
  if (mode === "lock") return "test/runtime/lock-child.ts"
  return "test/runtime/file-writer.ts"
}
