import type { Effect } from "effect"
import type { FileCallFailed } from "./runtime-failure.ts"

/** The filesystem calls used by disk saves and recovery, replaceable as a value in tests. */
export interface FileCalls<Handle> {
  /** Lists the exact UTF-8 names of plain files in this folder. */
  readonly plainNames: Effect.Effect<ReadonlyArray<string>, FileCallFailed>
  /** Opens a new temporary file exclusively. EEXIST means an existing entry was left intact. */
  readonly reserve: (name: string) => Effect.Effect<Handle, FileCallFailed>
  /** Writes all supplied bytes to the reserved file or fails, possibly after a partial write. */
  readonly write: (handle: Handle, bytes: Uint8Array) => Effect.Effect<void, FileCallFailed>
  /** Flushes the reserved file before publication. */
  readonly flushFile: (handle: Handle) => Effect.Effect<void, FileCallFailed>
  /** Closes a reserved file handle on every exit from preparation. */
  readonly close: (handle: Handle) => Effect.Effect<void, FileCallFailed>
  /** Reads one plain file without following a link. ENOENT means absent and ELOOP means nonplain. */
  readonly read: (name: string) => Effect.Effect<Uint8Array, FileCallFailed>
  /** Gives a prepared file a second name, failing with EEXIST for any occupied destination. */
  readonly link: (temporary: string, name: string) => Effect.Effect<void, FileCallFailed>
  /** Moves a prepared file to the destination, replacing it in one filesystem operation. */
  readonly rename: (temporary: string, name: string) => Effect.Effect<void, FileCallFailed>
  /** Flushes the folder after its game entry changes. */
  readonly flushFolder: Effect.Effect<void, FileCallFailed>
  /** Removes one temporary name. A failed cleanup can be retried on startup. */
  readonly remove: (temporary: string) => Effect.Effect<void, FileCallFailed>
}
