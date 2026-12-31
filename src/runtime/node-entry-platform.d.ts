declare module "node:fs" {
  /** Metadata used to check an entry's kind and hard-link count. */
  export interface EntryStats {
    /** The number of names pointing at the entry's inode. */
    readonly nlink: number
    /** Whether the entry is a regular file. */
    isFile(): boolean
  }
  /** Describes the entry itself, including when it is a symbolic link. */
  export function lstatSync(path: string): EntryStats
}
