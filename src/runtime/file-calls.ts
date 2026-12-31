import type { Effect } from "effect"
import type { FileCallFailed } from "./runtime-failure.ts"

/** Filesystem calls bound to one folder for saves, reads and recovery. */
export interface FileCalls<Handle> {
  /** Lists the exact UTF-8 names of plain files in this folder. */
  readonly plainNames: Effect.Effect<ReadonlyArray<string>, FileCallFailed>
  /** Creates a temporary file exclusively, leaving any occupied name intact. */
  readonly reserve: (name: string) => Effect.Effect<Handle, FileCallFailed>
  /** Writes all bytes to the reserved file or fails, possibly partway. */
  readonly write: (handle: Handle, bytes: Uint8Array) =>
    Effect.Effect<void, FileCallFailed>
  /** Flushes the reserved file before publication. */
  readonly flushFile: (handle: Handle) => Effect.Effect<void, FileCallFailed>
  /** Closes a reserved file handle on every exit from preparation. */
  readonly close: (handle: Handle) => Effect.Effect<void, FileCallFailed>
  /** Reads without following links. ENOENT is absent, ELOOP is nonplain. */
  readonly read: (name: string) => Effect.Effect<Uint8Array, FileCallFailed>
  /** Links the prepared file to the name, returning EEXIST if occupied. */
  readonly link: (temporary: string, name: string) =>
    Effect.Effect<void, FileCallFailed>
  /** Moves the prepared file over the destination in one atomic operation. */
  readonly rename: (temporary: string, name: string) =>
    Effect.Effect<void, FileCallFailed>
  /** Flushes the folder after its game entry changes. */
  readonly flushFolder: Effect.Effect<void, FileCallFailed>
  /** Removes one temporary name. A failed cleanup can be retried on startup. */
  readonly remove: (temporary: string) => Effect.Effect<void, FileCallFailed>
}
