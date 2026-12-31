declare module "node:sqlite" {
  /** The built-in SQLite handle that holds a scoped exclusive transaction. */
  export class DatabaseSync {
    /** Opens or creates the database at the supplied path. */
    constructor(path: string)
    /** Executes the supplied SQL, throwing an SQLite error on failure. */
    exec(sql: string): void
    /** Returns rows whose shape must be checked by the caller. */
    prepare(sql: string): { readonly all: () => ReadonlyArray<unknown> }
    /** Closes the handle, releasing its transaction and OS locks. */
    close(): void
  }
}
