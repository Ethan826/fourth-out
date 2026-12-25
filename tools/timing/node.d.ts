declare module "node:fs" {
  /** Reads a report as UTF-8 and throws if it cannot be read. */
  export function readFileSync(path: string, encoding: "utf8"): string

  /** An entry and its enclosing directory from a recursive listing. */
  export interface TimingDirectoryEntry {
    /** Name within the entry's parent directory. */
    readonly name: string
    /** Path to the entry's parent directory. */
    readonly parentPath: string
    /** Whether this entry is a regular file. */
    isFile(): boolean
  }
  /** Lists entries throughout a directory tree, with their types and paths. */
  export function readdirSync(
    path: string, options: { recursive: true; withFileTypes: true },
  ): ReadonlyArray<TimingDirectoryEntry>
}

declare module "node:path" {
  /** Resolves a report entry against the working directory. */
  export function resolve(directory: string, entry: string): string
}

declare module "node:process" {
  /** Command-line arguments beginning with the executable and script paths. */
  export const argv: ReadonlyArray<string>
  /** Ends the timing command with the given status. */
  export function exit(status: number): never
}
