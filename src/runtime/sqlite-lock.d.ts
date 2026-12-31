declare module "node:sqlite" {
  /** The built-in SQLite handle used for scoped exclusive transactions on Bun and Node. */
  export class DatabaseSync {
    /** Opens or creates the database at the supplied path. */
    constructor(path: string)
    /** Executes the supplied SQL, throwing an SQLite error on failure. */
    exec(sql: string): void
    /** Queries rows without a claimed shape before decoding or counting them. */
    prepare(sql: string): { readonly all: () => ReadonlyArray<unknown> }
    /** Closes the handle, releasing its transaction and OS locks. */
    close(): void
  }
}
