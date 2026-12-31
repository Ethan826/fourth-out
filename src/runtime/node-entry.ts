import { Effect, Option } from "effect"
import { lstatSync, type EntryStats } from "node:fs"
import { fileCall, hasFileCode } from "./runtime-failure.ts"

/**
 * Reads an entry's metadata without following links. Returns none on ENOENT
 * and propagates other lookup failures.
 */
export const entryStatus = (path: string) =>
  fileCall(() => Option.some(lstatSync(path))).pipe(
    Effect.catchIf(
      (failure) => hasFileCode(failure, "ENOENT"),
      () => Effect.succeed(Option.none<EntryStats>()),
    ),
  )
