declare module "node:path" {
  /** Returns the parent portion without resolving links. */
  export function dirname(path: string): string
  /** Returns the last nonempty component of a path. */
  export function basename(path: string): string
  /** Resolves paths lexically for the in-memory filesystem. */
  export function resolve(...paths: ReadonlyArray<string>): string
}

declare module "node:os" {
  /** Gives the current user's home directory. */
  export function homedir(): string
}
