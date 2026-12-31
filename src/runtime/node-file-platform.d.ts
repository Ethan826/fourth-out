declare module "node:fs" {
  /** POSIX flags for exclusive creation and non-following reads. */
  export const constants: {
    readonly O_CREAT: number
    readonly O_DIRECTORY: number
    readonly O_EXCL: number
    readonly O_NOFOLLOW: number
    readonly O_NONBLOCK: number
    readonly O_RDONLY: number
    readonly O_WRONLY: number
  }
  /** The plain-file predicate on a successful metadata lookup. */
  export interface PlainFileStats {
    isFile(): boolean
  }
  /** Lists direct entries, preserving the original bytes of their names. */
  export function readdirSync(
    path: string,
    options: { readonly encoding: "buffer" },
  ): ReadonlyArray<Uint8Array>
  /** Metadata used to check an entry's kind and hard-link count. */
  export interface EntryStats {
    /** The number of names pointing at the entry's inode. */
    readonly nlink: number
    isFile(): boolean
  }
  /** Describes the entry itself, without following a symbolic link. */
  export function lstatSync(path: string): EntryStats
  /** Checks the opened entry even if the name changed after lookup. */
  export function fstatSync(handle: number): PlainFileStats
  /** Opens a path under the supplied flags and returns its descriptor. */
  export function openSync(path: string, flags: number, mode?: number): number
  /** Reads all bytes from the descriptor's current offset, leaving it open. */
  export function readFileSync(handle: number): Uint8Array
  /** Writes all bytes from the descriptor's current offset, leaving it open. */
  export function writeFileSync(handle: number, bytes: Uint8Array): void
  /** Flushes a file or folder descriptor. */
  export function fsyncSync(handle: number): void
  /** Closes an open descriptor. */
  export function closeSync(handle: number): void
  /** Creates a hard link without replacing an existing destination. */
  export function linkSync(from: string, to: string): void
  /** Atomically replaces a name on the same filesystem. */
  export function renameSync(from: string, to: string): void
  /** Removes one name, without following it or removing a directory. */
  export function unlinkSync(path: string): void
}
