import { Context, Data, type Semaphore } from "effect"

interface FolderPath {
  /** The requested path, possibly relative or naming a missing directory. */
  readonly folder: string
}

/** The requested folder could not be opened or created with its parents. */
export class GameFolderUnusable extends Data.TaggedError(
  "GameFolderUnusable",
)<FolderPath & {
  /** The underlying failure as reported by the platform. */
  readonly detail: string
}> {}

/** Another scope or process holds the folder lock. */
export class FolderInUse extends Data.TaggedError("FolderInUse")<FolderPath> {}

/** The lock entry is unusable and was left in place. */
export class FolderLockUnusable extends Data.TaggedError(
  "FolderLockUnusable",
)<FolderPath & {
  /** The platform diagnostic or the reason the entry cannot hold the lock. */
  readonly detail: string
}> {}

/** An exclusively held folder, valid for the layer's scope. */
export interface LockedFolder {
  /** Absolute path to the folder after resolving filesystem aliases. */
  readonly folder: string
  /** One permit that serializes saves across all stores under this lock. */
  readonly writes: Semaphore.Semaphore
}

/** A scoped lock that excludes other holders until shutdown or process exit. */
export class FolderLock extends Context.Service<FolderLock, LockedFolder>()(
  "fourth-out/domain/FolderLock",
) {}
