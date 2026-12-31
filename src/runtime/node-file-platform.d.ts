declare module "node:fs" {
  /** POSIX flags used for exclusive creation and non-following reads on local disk. */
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
  /** Lists direct entries with names in their original bytes on both Bun and Node. */
  export function readdirSync(
    path: string,
    options: { readonly encoding: "buffer" },
  ): ReadonlyArray<Uint8Array>
  /** Adds the regular-file predicate to the existing lstat declaration. */
  export interface EntryStats {
    /** The number of names pointing at the entry's inode. */
    readonly nlink: number
    isFile(): boolean
  }
  /** Describes the entry itself, without following a symbolic link. */
  export function lstatSync(path: string): EntryStats
  /** Describes the opened entry, guarding against a name changed between lstat and open. */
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
