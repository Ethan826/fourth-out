import * as Context from "effect/Context"
import * as Data from "effect/Data"
import type * as Semaphore from "effect/Semaphore"

interface FolderPath {
  /** The caller's path to the folder, which may be relative or absent. */
  readonly folder: string
}

/** The requested folder could not be opened or created with its parents. */
export class GameFolderUnusable extends Data.TaggedError("GameFolderUnusable")<FolderPath & {
  /** The underlying failure as reported by the platform. */
  readonly detail: string
}> {}

/** Another scope or process holds the folder lock. */
export class FolderInUse extends Data.TaggedError("FolderInUse")<FolderPath> {}

/** The lock entry is unusable and was left in place. */
export class FolderLockUnusable extends Data.TaggedError("FolderLockUnusable")<FolderPath & {
  /** The underlying failure as reported by the platform, or the invalid entry kind. */
  readonly detail: string
}> {}

/** The capability for one exclusively held folder, valid for the layer's scope. */
export interface LockedFolder {
  /** Absolute path to the folder after resolving filesystem aliases. */
  readonly folder: string
  /** One permit shared by all stores built under this lock, for serializing saves. */
  readonly writes: Semaphore.Semaphore
}

/** A scoped lock that excludes other holders until shutdown or process exit. */
export class FolderLock extends Context.Service<FolderLock, LockedFolder>()("fourth-out/domain/FolderLock") {}
