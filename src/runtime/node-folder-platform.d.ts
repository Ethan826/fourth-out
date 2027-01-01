declare module "node:fs" {
  /** Canonicalizes an existing path, following directory aliases. */
  export function realpathSync(path: string): string
  /** Creates the folder and any missing parents. */
  export function mkdirSync(
    path: string, options: { readonly recursive: true },
  ): string | undefined
  /** Checks whether the resolved path denotes a directory. */
  export function statSync(path: string): {
    isDirectory(): boolean
    isFile(): boolean
  }
  /** Reads exact device and inode numbers for directory identity. */
  export function statSync(path: string, options: {
    readonly bigint: true
  }): {
    readonly dev: bigint
    readonly ino: bigint
  }
}
